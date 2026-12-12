"""Respaldo, prueba de restauración y preparación controlada de Nexo V1."""
import argparse
from datetime import datetime, timezone
import getpass
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from uuid import UUID

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict

ROOT = Path(__file__).resolve().parent
SOURCE_REF = "hvjqftjyzpvnkdsbjmwt"
SCHEMAS = ("public", "privado", "auth", "storage", "cron", "vault", "realtime", "supabase_migrations")
FILES = ("bitacora.dump", "roles.sql", "snapshot.json", "estructura.json", "automatizaciones.json", "configuracion.json")
MIGRATION = ROOT / "20261212002811_nexo_v1_consulta.sql"


def private_path(value):
    path = Path(value).expanduser().resolve()
    if any((folder / ".git").exists() for folder in (path, *path.parents)):
        raise ValueError("El directorio de respaldo debe estar fuera de Git.")
    return path


def connection_settings(local=False, from_file=None, certificate=None):
    kind = "local de restauración" if local else "de Bitácora V1 (Direct o Session pooler)"
    dsn = (private_path(from_file).read_text(encoding="utf-8-sig").strip() if from_file
           else getpass.getpass(f"Conexión PostgreSQL {kind}: "))
    supplied = conninfo_to_dict(dsn)
    allowed = {"host", "port", "user", "password", "dbname", "sslmode", "sslrootcert"}
    if supplied.keys() - allowed:
        raise ValueError("La conexión contiene parámetros no admitidos.")
    host, user = supplied.get("host", ""), supplied.get("user", "")
    if local:
        if host not in {"127.0.0.1", "::1", "localhost"} or not supplied.get("dbname"):
            raise ValueError("La prueba de restauración solo admite una base local explícita.")
    else:
        direct = host == f"db.{SOURCE_REF}.supabase.co" and user == "postgres"
        pooler = host.endswith(".pooler.supabase.com") and user == f"postgres.{SOURCE_REF}"
        if not (direct or pooler) or supplied.get("dbname", "postgres") != "postgres":
            raise ValueError("La conexión no coincide con el proyecto de Bitácora V1.")
        supplied["sslmode"] = "verify-full"
        if certificate is not None:
            if not certificate.is_file():
                raise ValueError("No se encontró el certificado CA de Supabase.")
            supplied["sslrootcert"] = str(certificate.resolve())
        supplied.setdefault("sslrootcert", "system")
        supplied.setdefault("dbname", "postgres")
    if "password" not in supplied:
        supplied["password"] = getpass.getpass("Contraseña de PostgreSQL: ")
    supplied["connect_timeout"] = "15"
    return supplied


def dump_env(settings):
    result = {key: value for key, value in os.environ.items() if not key.upper().startswith("PG")}
    names = {"host":"PGHOST", "port":"PGPORT", "user":"PGUSER", "password":"PGPASSWORD",
             "dbname":"PGDATABASE", "sslmode":"PGSSLMODE", "sslrootcert":"PGSSLROOTCERT",
             "connect_timeout":"PGCONNECT_TIMEOUT"}
    result.update({names[name]: value for name, value in settings.items()})
    result["PGAPPNAME"] = "nexo-respaldo"
    return result


def run_pg(binary, args, env, paths, output=None):
    command = shutil.which(binary, path=str(paths) if paths else None)
    if not command:
        raise ValueError(f"Falta {binary}. Usa binarios de PostgreSQL 17 o posteriores.")
    if output is None:
        subprocess.run([command, *args], env=env, check=True, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL)
    else:
        with output.open("wb") as log:
            subprocess.run([command, *args], env=env, check=True, stdout=log, stderr=log)


def json_to(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf8")


def json_from(path):
    return json.loads(path.read_text(encoding="utf8"))


def sha(path):
    digest = sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def inventory(connection, schemas=SCHEMAS, exclude_new=False):
    connection.execute("set local timezone to 'UTC'")
    rows = connection.execute(
        """select n.nspname, c.relname
             from pg_class c join pg_namespace n on n.oid=c.relnamespace
             where n.nspname=any(%s) and c.relkind in ('r','p')
             order by 1,2""", (list(schemas),)
    ).fetchall()
    snapshot = {}
    for schema, name in rows:
        if exclude_new and name.startswith("nexo_v1_"):
            continue
        table = sql.Identifier(schema, name)
        record = connection.execute(sql.SQL("""select count(*), sha256(convert_to(
            coalesce(string_agg(fingerprint, '' order by fingerprint), ''), 'UTF8'))
            from (select encode(sha256(convert_to(to_jsonb(t)::text, 'UTF8')), 'hex') fingerprint
                  from {} t) hashed""").format(table)).fetchone()
        snapshot[f"{schema}.{name}"] = {"rows": record[0], "sha256": bytes(record[1]).hex()}
    return snapshot


def structure(connection):
    connection.execute("set local search_path to public, extensions")
    return connection.execute("""
      select jsonb_build_object(
        'acl_tablas',(select coalesce(jsonb_agg(jsonb_build_array(
          n.nspname,c.relname,pg_get_userbyid(c.relowner),c.relrowsecurity,c.relforcerowsecurity,
          array(select g::text from unnest(coalesce(c.relacl,acldefault('r',c.relowner))) as g order by g::text))
          order by n.nspname,c.relname),'[]'::jsonb)
          from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where n.nspname in ('public','privado') and c.relkind in ('r','p','v')),
        'policies',(select coalesce(jsonb_agg(to_jsonb(p) order by schemaname,tablename,policyname),'[]'::jsonb)
          from pg_policies p where p.schemaname in ('public','privado','storage','auth')),
        'funciones',(select coalesce(jsonb_agg(jsonb_build_array(
          n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),pg_get_userbyid(p.proowner),
          p.prosecdef,pg_get_functiondef(p.oid),p.proconfig,
          array(select g::text from unnest(coalesce(p.proacl,acldefault('f',p.proowner))) as g order by g::text))
          order by n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)),'[]'::jsonb)
          from pg_proc p join pg_namespace n on n.oid=p.pronamespace
          where n.nspname in ('public','privado') and p.prokind in ('f','p')),
        'schema',(select coalesce(jsonb_agg(jsonb_build_array(n.nspname,pg_get_userbyid(n.nspowner),
          array(select g::text from unnest(coalesce(n.nspacl,acldefault('n',n.nspowner))) as g order by g::text))
          order by n.nspname),'[]'::jsonb) from pg_namespace n where n.nspname in ('public','privado'))
      )""").fetchone()[0]


def canonical_structure(snapshot):
    # ACLs describe sets of grants. Regional collations can sort the PUBLIC grant differently.
    for kind, acl_index in (("acl_tablas", 5), ("funciones", 7), ("schema", 2)):
        for entry in snapshot[kind]:
            entry[acl_index].sort()
    return {kind: sorted(entries, key=lambda entry: json.dumps(entry, sort_keys=True))
            for kind, entries in snapshot.items()}


def configuration(connection):
    return connection.execute("""
      select jsonb_build_object(
        'servidor', current_setting('server_version'),
        'base', (select jsonb_build_object('encoding', pg_encoding_to_char(encoding),
          'collation', datcollate, 'character_type', datctype, 'locale_provider', datlocprovider,
          'locale', datlocale, 'acl', datacl) from pg_database where datname = current_database()),
        'extensiones', (select jsonb_object_agg(extname, extversion) from pg_extension),
        'ajustes', (select coalesce(jsonb_agg(jsonb_build_object(
          'ambito', case when s.setdatabase = 0 then 'global' else 'base' end,
          'rol', case when s.setrole = 0 then null else pg_get_userbyid(s.setrole) end,
          'configuracion', s.setconfig) order by s.setdatabase, s.setrole), '[]'::jsonb)
          from pg_db_role_setting s
          where s.setdatabase = 0 or s.setdatabase = (select oid from pg_database where datname = current_database()))
      )""").fetchone()[0]


def validate_manifest(path, require_restored=False):
    manifest = json_from(path / "manifest.json")
    actual = {name: sha(path / name) for name in FILES}
    if manifest.get("project") != SOURCE_REF or manifest.get("files") != actual:
        raise ValueError("El respaldo está incompleto o no coincide con su manifiesto.")
    if require_restored:
        receipt = path / "restauracion-verificada.json"
        if not receipt.is_file():
            raise ValueError("Restaura y verifica este respaldo antes de preparar la base.")
        restored = json_from(receipt)
        if restored.get("files") != actual or restored.get("manifest_sha") != sha(path / "manifest.json"):
            raise ValueError("Falta verificar la restauración de este respaldo.")
    return actual


def backup(path, binaries, connection_file, certificate=None):
    if path.exists():
        raise ValueError("Elige un directorio privado nuevo para evitar sobreescribir otro respaldo.")
    settings = connection_settings(from_file=connection_file, certificate=certificate)
    env = dump_env(settings)
    with psycopg.connect(**settings) as source:
        source.execute("set transaction isolation level repeatable read read only")
        source.execute("set local lock_timeout to '4s'")
        if not source.execute("select to_regclass('public.usuarios') is not null").fetchone()[0]:
            raise ValueError("El destino no contiene el esquema esperado de Bitácora.")
        storage = source.execute("select count(*) from storage.objects").fetchone()[0]
        if storage:
            raise ValueError("Aparecieron objetos de Storage. Respáldalos primero con la API de Storage.")
        path.mkdir(mode=0o700, parents=True)
        exported_snapshot = source.execute("select pg_export_snapshot()").fetchone()[0]
        tables = inventory(source)
        jobs = source.execute("select coalesce(jsonb_agg(to_jsonb(j) order by jobid),'[]'::jsonb) from cron.job j").fetchone()[0]
        runs = source.execute("select coalesce(jsonb_agg(to_jsonb(r) order by runid),'[]'::jsonb) from cron.job_run_details r").fetchone()[0]
        json_to(path / "snapshot.json", tables)
        json_to(path / "estructura.json", structure(source))
        json_to(path / "configuracion.json", configuration(source))
        json_to(path / "automatizaciones.json", {"job": jobs, "job_run_details": runs, "storage_objects": storage})
        run_pg("pg_dump", ["--format=custom", "--snapshot", exported_snapshot, "--lock-wait-timeout=4s",
                           "--file", str(path / "bitacora.dump")], env, binaries, path / "pg_dump.log")
    run_pg("pg_dumpall", ["--roles-only", "--no-role-passwords", "--file", str(path / "roles.sql")],
           env, binaries, path / "pg_dumpall.log")
    run_pg("pg_restore", ["--list", str(path / "bitacora.dump")], env, binaries, path / "contenido.txt")
    json_to(path / "manifest.json", {"project":SOURCE_REF, "captured_at":datetime.now(timezone.utc),
                                   "files":{name:sha(path / name) for name in FILES}})
    print("Respaldo local generado. Falta restaurarlo en un PostgreSQL aislado y comparar su contenido.")


def restore_cron_metadata(connection, private_json):
    # pg_dump may omit content of extension-managed tables. Fill an empty local table only.
    for table, pk in (("job","jobid"), ("job_run_details","runid")):
        records = private_json[table]
        if not records:
            continue
        ref = sql.Identifier("cron", table)
        count = connection.execute(sql.SQL("select count(*) from {}").format(ref)).fetchone()[0]
        if count:
            continue
        connection.execute(sql.SQL("""insert into {} select (jsonb_populate_record(null::{}, item)).*
            from jsonb_array_elements(%s::jsonb) as item""").format(ref,ref), (json.dumps(records, default=str),))
        seq = connection.execute("select pg_get_serial_sequence(%s,%s)",(f"cron.{table}",pk)).fetchone()[0]
        if seq:
            connection.execute("select setval(%s::regclass,%s)",(seq,max(row[pk] for row in records)))


def verify(path, binaries):
    files = validate_manifest(path)
    settings = connection_settings(local=True)
    # The restore host must also be isolated from external services. The operator provisions it
    # with the same PostgreSQL extensions and expected roles before using this command.
    with psycopg.connect(**settings) as target:
        tables = target.execute("""select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
                                    where c.relkind in ('r','p') and n.nspname in ('public','privado')""").fetchone()[0]
        if tables:
            raise ValueError("Usa una base local vacía. La prueba no sobreescribe datos.")
        cron_off = target.execute("select current_setting('cron.launch_active_jobs', true)").fetchone()[0]
        if cron_off != "off":
            raise ValueError("Deshabilita cron.launch_active_jobs en el servidor local y bloquea su salida de red.")
    run_pg("pg_restore", ["--exit-on-error", "--single-transaction", "--dbname", settings["dbname"], str(path / "bitacora.dump")],
           dump_env(settings), binaries, path / "pg_restore.log")
    with psycopg.connect(**settings) as target:
        restore_cron_metadata(target, json_from(path / "automatizaciones.json"))
    verify_contents(path, settings, files)


def verify_contents(path, settings, files):
    with psycopg.connect(**settings) as target:
        target.execute("set transaction isolation level repeatable read read only")
        if target.execute("select current_setting('cron.launch_active_jobs', true)").fetchone()[0] != "off":
            raise ValueError("La comprobación requiere Cron apagado en la copia restaurada.")
        restored = inventory(target)
        acl = structure(target)
        config = configuration(target)
    original = json_from(path / "snapshot.json")
    if original != restored:
        raise ValueError("La restauración no reprodujo todos los conteos y huellas de la fuente.")
    if canonical_structure(acl) != canonical_structure(json_from(path / "estructura.json")):
        raise ValueError("La restauración no reprodujo las funciones, políticas o permisos originales.")
    source_config = json_from(path / "configuracion.json")
    for base in (config["base"], source_config["base"]):
        if base["acl"] is not None:
            base["acl"].sort()
    if config["extensiones"] != source_config["extensiones"] or config["base"] != source_config["base"]:
        raise ValueError("La restauración requiere las mismas extensiones, configuración regional y permisos de base.")
    for snapshot in (config, source_config):
        for setting in snapshot["ajustes"]:
            setting["configuracion"].sort()
        snapshot["ajustes"].sort(key=lambda setting: (setting["ambito"], setting["rol"] or ""))
    if config["ajustes"] != source_config["ajustes"]:
        raise ValueError("La restauración no reprodujo los ajustes originales de la base y sus roles.")
    json_to(path / "restauracion-verificada.json", {"files":files, "manifest_sha":sha(path / "manifest.json"),
                                                 "verified_at":datetime.now(timezone.utc), "tables":len(original)})
    print(f"Restauración comprobada. Coinciden los conteos y huellas de {len(original)} tablas.")


def stage(path, connection_file, certificate=None):
    files = validate_manifest(path, require_restored=True)
    settings = connection_settings(from_file=connection_file, certificate=certificate)
    with psycopg.connect(**settings) as source:
        source.execute("set transaction isolation level repeatable read")
        source.execute("set local lock_timeout to '4s'")
        source.execute("select pg_advisory_xact_lock(24514)")
        before = inventory(source)
        source.execute(MIGRATION.read_text(encoding="utf8"), prepare=False)
        source.execute("insert into privado.nexo_v1_control(respaldo_sha) values (%s)", (files["bitacora.dump"],))
        if before != inventory(source, exclude_new=True):
            raise ValueError("Cambió una tabla histórica durante el ensayo. Se revierte la transacción.")
    print("Esquema aditivo instalado. La consulta sigue deshabilitada.")


def link(path, auth_id, connection_file, certificate=None):
    files = validate_manifest(path, require_restored=True)
    settings = connection_settings(from_file=connection_file, certificate=certificate)
    username = getpass.getpass("Usuario web histórico cuya identidad ya verificó el propietario: ")
    with psycopg.connect(**settings) as source:
        match = source.execute("select respaldo_sha = %s from privado.nexo_v1_control where unico",
                               (files["bitacora.dump"],)).fetchone()
        if match != (True,):
            raise ValueError("El respaldo no corresponde a la etapa preparada.")
        source.execute("select privado.nexo_v1_vincular(%s,%s)", (auth_id, username))
    print("Correo confirmado vinculado al identificador histórico.")


def enable(path, connection_file, certificate=None):
    files = validate_manifest(path, require_restored=True)
    settings = connection_settings(from_file=connection_file, certificate=certificate)
    with psycopg.connect(**settings) as source:
        row = source.execute("""update privado.nexo_v1_control
            set activo = true where unico and respaldo_sha = %s
            and exists(select 1 from privado.nexo_v1_cuentas)
            returning activo""", (files["bitacora.dump"],)).fetchone()
        if row != (True,):
            raise ValueError("Falta vincular una cuenta o el respaldo no corresponde a la etapa preparada.")
    print("Consulta habilitada para el despliegue autorizado.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["respaldo", "verificar", "preparar", "vincular", "habilitar"])
    parser.add_argument("--directorio", required=True)
    parser.add_argument("--pg-bin", type=Path, help="Directorio de binarios nativos PostgreSQL")
    parser.add_argument("--auth-id", type=UUID)
    parser.add_argument("--conexion-local", help="Ruta a un archivo privado con la cadena de conexión, fuera de Git")
    parser.add_argument("--certificado", type=Path, help="Certificado CA oficial para conectarse a Supabase")
    args = parser.parse_args()
    path = private_path(args.directorio)
    if args.action == "respaldo":
        backup(path, args.pg_bin, args.conexion_local, args.certificado)
    elif args.action == "verificar":
        verify(path, args.pg_bin)
    elif args.action == "preparar":
        stage(path, args.conexion_local, args.certificado)
    elif args.action == "habilitar":
        enable(path, args.conexion_local, args.certificado)
    else:
        if not args.auth_id:
            parser.error("vincular requiere --auth-id")
        link(path, args.auth_id, args.conexion_local, args.certificado)


if __name__ == "__main__":
    try:
        main()
    except ValueError as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
    except (psycopg.Error, OSError, subprocess.CalledProcessError):
        print("No se completó la operación. Revisa conexión y archivos de diagnóstico privados.", file=sys.stderr)
        sys.exit(1)
