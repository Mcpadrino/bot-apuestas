import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = new URL("../../supabase/", import.meta.url);
const account = "a82fa698-582c-4f13-a9a2-89e4436ba868";
const second = "c6c4ff6b-972a-4bc8-9c0f-4085139ea726";
const snapshotSha = "a".repeat(64);
const db = new PGlite({ extensions: { pgcrypto } });
after(() => db.close());
const get = async (query, params = []) => (await db.query(query, params)).rows[0]?.value;
const identity = (action, data = {}, proof = snapshotSha) =>
  get("select public.nexo_v1_identidad($1,$2,$3) as value", [action, JSON.stringify(data), proof]);
const community = (action, data = {}) =>
  get("select public.nexo_v1_comunidad($1,$2,$3) as value", [action, JSON.stringify(data), snapshotSha]);

const preserved = () => get(`select jsonb_build_object(
  'usuarios',(select jsonb_agg(to_jsonb(x) order by chat_id) from public.usuarios x),
  'apuestas',(select jsonb_agg(to_jsonb(x) order by id) from public.apuestas x),
  'publicaciones',(select jsonb_agg(to_jsonb(x) order by id) from public.publicaciones x),
  'config',(select jsonb_agg(to_jsonb(x) order by clave) from public.config x),
  'sesiones',(select jsonb_agg(to_jsonb(x) order by token_hash) from privado.sesiones x)
) as value`);

test("consulta aditiva conserva registros y permisos, vincula una identidad y revierte sin afectar V1", async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz);
  `);
  const v1 = await readFile(new URL("esquema.sql", root), "utf8");
  const initial = v1.slice(0, v1.lastIndexOf("-- ======================= secretos"))
    .replace("create extension if not exists pgcrypto;", "create schema extensions; create extension pgcrypto with schema extensions;")
    .replace(/^create extension if not exists pg_(cron|net);\r?\n/gm, "");
  await db.exec(initial);
  await db.exec(`
    insert into public.usuarios(chat_id,nombre,usuario_web,tema,perfil)
    values ('legacy-1','Cuenta de prueba','cuenta1','{"modo":"oscuro"}','{"bio":"De prueba"}'),
           ('legacy-2','Otra cuenta de prueba','cuenta2',null,'{}');
    insert into public.apuestas(usuario,seleccion,cuota,monto,cobro) values ('legacy-1','Prueba de integridad',2,25,30);
    insert into public.publicaciones(usuario,texto,expira,historia,imagen,apuesta_id)
    values ('legacy-1','Historia que debe sobrevivir', now()-interval '1 day', true, 'data:image/png;base64,AA==', null),
           ('legacy-1','Texto de prueba', now()+interval '1 day', false, 'data:image/png;base64,AA==', 1);
    insert into public.config (clave,valor) values ('calibracion', '{"temperatura":1.3}');
    insert into privado.secretos(nombre,valor) values ('bot','fixture');
    insert into privado.sesiones(token_hash,chat_id)
      values (encode(extensions.digest('sesion-original','sha256'),'hex'),'legacy-1');
  `);
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'demo@example.test',null),($2,'otro@example.test',now())", [account, second]);
  const before = await preserved();
  const migration = await readFile(new URL("migracion-v1/20261212002811_nexo_v1_consulta.sql", root), "utf8");
  await db.exec(migration);
  assert.deepEqual(await preserved(), before);
  await assert.rejects(identity("estado"), /no está habilitada/);
  await db.query("insert into privado.nexo_v1_control(respaldo_sha,activo) values ($1,true)", [snapshotSha]);
  assert.equal(await identity("estado"), true);
  await assert.rejects(identity("estado", {}, "b".repeat(64)), /no está habilitada/);

  const authz = await get(`select jsonb_build_object(
    'anon',has_function_privilege('anon','public.nexo_v1_identidad(text,jsonb,text)','EXECUTE'),
    'auth',has_function_privilege('authenticated','public.nexo_v1_comunidad(text,jsonb,text)','EXECUTE'),
    'service',has_function_privilege('service_role','public.nexo_v1_identidad(text,jsonb,text)','EXECUTE'),
    'provision',has_function_privilege('service_role','privado.nexo_v1_vincular(uuid,text)','EXECUTE')
  ) as value`);
  assert.deepEqual(authz, { anon:false, auth:false, service:true, provision:false });
  await assert.rejects(db.query("select privado.nexo_v1_vincular($1,'cuenta1')", [account]), /debe estar confirmada/);
  await db.query("update auth.users set email_confirmed_at=now() where id=$1", [account]);
  await db.query("select privado.nexo_v1_vincular($1,'cuenta1')", [account]);
  await assert.rejects(db.query("select privado.nexo_v1_vincular($1,'cuenta1')", [second]), /duplicate key/);
  assert.equal(await identity("sesion", { id:second }), null);

  const token = (await identity("sesion", { id:account })).token;
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(await identity("resolver", { token }), "legacy-1");
  assert.equal(await get("select public.web('fixture','sesion',$1) as value", [JSON.stringify({token})]), null);
  await identity("aceptar_terminos", {usuario:"legacy-1"});
  const feed = await community("feed",{usuario:"legacy-1"});
  assert.equal(feed.length,1);
  assert.equal(feed[0].apuesta.cobro,null);
  assert.equal(feed[0].apuesta.monto,null);
  assert.equal(await community("imagen",{usuario:"legacy-1",id:1}),null);
  assert.equal(await community("imagen",{usuario:"legacy-1",id:2}),"data:image/png;base64,AA==");
  await assert.rejects(community("feed",{usuario:"legacy-2"}), /Sin permiso/);
  assert.deepEqual(await preserved(), before);

  await db.exec(await readFile(new URL("migracion-v1/desactivar.sql", root),"utf8"));
  await assert.rejects(identity("resolver",{token}), /no está habilitada/);
  assert.equal(await get("select public.web('fixture','sesion',$1) as value", [JSON.stringify({token:"sesion-original"})]), "legacy-1");
  assert.deepEqual(await preserved(), before);
});
