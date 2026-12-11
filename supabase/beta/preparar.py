"""Instala Nexo en el proyecto de pruebas usando la conexión de PostgreSQL."""
import argparse
import getpass
from pathlib import Path
import re
import sys
from uuid import UUID

import psycopg
from psycopg.conninfo import conninfo_to_dict

ROOT = Path(__file__).resolve().parent
V1_REF = "hvjqftjyzpvnkdsbjmwt"


def run(ref, demo):
    if not re.fullmatch(r"[a-z0-9]{20}", ref) or ref == V1_REF:
        raise SystemExit("Indica la referencia de un proyecto beta distinto de Bitácora.")
    dsn = getpass.getpass("Conexión Direct o Session pooler del proyecto beta: ")
    settings = conninfo_to_dict(dsn)
    host, user = settings.get("host", ""), settings.get("user", "")
    direct = host == f"db.{ref}.supabase.co" and user == "postgres"
    pooler = host.endswith(".pooler.supabase.com") and user == f"postgres.{ref}"
    if not (direct or pooler) or settings.get("hostaddr") or settings.get("service"):
        raise SystemExit("La conexión no coincide con la referencia beta.")
    if not settings.get("password"):
        settings["password"] = getpass.getpass("Contraseña de PostgreSQL del proyecto beta: ")
    settings["sslmode"] = "verify-full"
    settings.setdefault("sslrootcert", "system")
    settings.setdefault("connect_timeout", "12")

    key = None if demo else getpass.getpass("Clave BOT_CLAVE nueva del almacén privado: ")
    if key is not None and (len(key) < 32 or re.search(r"\s", key)):
        raise SystemExit("Usa una clave nueva de al menos 32 caracteres sin espacios.")
    with psycopg.connect(**settings) as connection:
        if demo:
            seed = (ROOT / "ejemplos" / "demostracion.sql").read_text(encoding="utf8")
            connection.execute(seed.replace("00000000-0000-0000-0000-000000000000", str(demo)), prepare=False)
        else:
            for migration in sorted((ROOT / "migrations").glob("*.sql")):
                connection.execute(migration.read_text(encoding="utf8"), prepare=False)
            connection.execute("insert into privado.secretos (nombre, valor) values ('bot', %s)", (key,))
    print("Datos de demostración vinculados." if demo else "Esquema aislado instalado.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", required=True)
    parser.add_argument("--demo", type=UUID, help="UUID de un correo de demostración verificado")
    args = parser.parse_args()
    try:
        run(args.ref, args.demo)
    except (psycopg.Error, ValueError) as error:
        print("Instalación interrumpida. Comprueba la referencia, el certificado, la conexión y que el destino sea nuevo.",
              file=sys.stderr)
        if getattr(error, "sqlstate", None):
            print(f"SQLSTATE {error.sqlstate}", file=sys.stderr)
        sys.exit(1)
