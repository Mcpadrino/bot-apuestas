import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const base = new URL("../../supabase/beta/", import.meta.url);
const load = (path) => readFile(new URL(path, base), "utf8");
const ACCOUNT = "8e0f36d7-eaf0-4b99-a92c-e2fe4a7cc45e";
const SECOND = "6ff05169-9e5d-4c42-a4c5-22e4f3e0892a";
const DEMO = "c8e17a47-64ae-4ca6-ad19-88bc6353f205";
const BOT_FIXTURE = "test-fixture-with-no-service-credentials";
let db;
let snapshot;
let token;

async function scalar(sql, params = []) { return (await db.query(sql, params)).rows[0]?.value; }
function identity(action, data) { return scalar("select public.nexo_identidad($1,$2) as value", [action, JSON.stringify(data)]); }
function rpc(name, action, data) { return scalar("select public." + name + "($1,$2,$3) as value", [BOT_FIXTURE, action, JSON.stringify(data)]); }

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz);
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    alter table storage.buckets enable row level security;
  `);
  snapshot = await load("migrations/20261211223113_nexo_beta_base.sql");
  await db.exec(snapshot);
  await db.exec(await load("migrations/20261211223117_nexo_beta_identidad.sql"));
  await db.query("insert into privado.secretos(nombre,valor) values ('bot',$1)", [BOT_FIXTURE]);
  for (const [id, mail] of [[ACCOUNT, "primary@example.test"], [SECOND, "second@example.test"], [DEMO, "demo@example.test"]]) {
    await db.query("insert into auth.users(id,email) values ($1,$2)", [id, mail]);
  }
  await db.exec("insert into privado.invitaciones(codigo,usos_max,expira) values ('UNACUENTA',1,now()+interval '1 day')");
});

after(async () => db?.close());

test("bootstrap nuevo, RPC privadas, RLS, estructura sin cron y bucket privado", async () => {
  assert.equal(await scalar("select has_function_privilege('anon','public.nexo_identidad(text,jsonb)','execute') as value"), false);
  assert.equal(await scalar("select has_function_privilege('authenticated','public.neto_mov(text)','execute') as value"), false);
  assert.equal(await scalar("select has_function_privilege('service_role','public.nexo_identidad(text,jsonb)','execute') as value"), true);
  assert.equal(await scalar("select has_table_privilege('authenticated','public.apuestas','select') as value"), false);
  assert.equal(await scalar("select bool_and(rowsecurity) as value from pg_tables where schemaname in ('public','privado')"), true);
  assert.equal(await scalar("select public as value from storage.buckets where id='nexo-imagenes'"), false);
  assert.equal(await scalar("select to_regclass('cron.job') as value"), null);
  await assert.rejects(db.exec(snapshot), /proyecto independiente y vacío/);
});

test("correo verificado y cupo de invitación de un solo uso", async () => {
  assert.equal(await identity("invitacion", { codigo: "UNACUENTA" }), true);
  for (const id of [ACCOUNT, SECOND]) {
    assert.equal(await identity("preparar", { id, codigo: "UNACUENTA", nombre: "Cuenta aislada", v: "2026-11-10" }), true);
  }
  assert.equal(await identity("sesion", { id: ACCOUNT }), null);
  await db.query("update auth.users set email_confirmed_at=now() where id in ($1,$2)", [ACCOUNT, SECOND]);
  const account = await identity("sesion", { id: ACCOUNT });
  token = account.token;
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(await identity("sesion", { id: SECOND }), null);
  assert.equal(await identity("invitacion", { codigo: "UNACUENTA" }), false);
  assert.equal(await rpc("web", "sesion", { token }), "w" + ACCOUNT.replaceAll("-", ""));
});

test("demostración ficticia, retención de historias y revocación de sesión", async () => {
  await db.query("update auth.users set email_confirmed_at=now() where id=$1", [DEMO]);
  const sample = await load("ejemplos/demostracion.sql");
  await db.exec(sample.replace("00000000-0000-0000-0000-000000000000", DEMO));
  const user = "w" + DEMO.replaceAll("-", "");
  assert.match((await rpc("web", "todas", { usuario: user })).nombre, /datos ficticios/);
  assert.equal((await rpc("notif", "bandeja", { usuario: user })).lista.length, 1);
  const visible = await rpc("comunidad", "feed", { usuario: user });
  assert.ok(visible.some(row => row.historia && row.uid));
  await db.exec("update public.publicaciones set expira=now()-interval '1 hour' where historia");
  assert.ok(!(await rpc("comunidad", "feed", { usuario: user })).some(row => row.historia));
  assert.match(await scalar("select texto as value from public.publicaciones where historia"), /ficticia/);
  await identity("revocar", { id: ACCOUNT });
  assert.equal(await rpc("web", "sesion", { token }), null);
});
