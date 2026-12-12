import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import web from "../api/web.js";
import img from "../api/img.js";
import lottery from "../api/melate.js";
import automation from "../api/automatizacion.js";
import { BITACORA_V1_REF, MIGRATION_BRANCH, migrationPreviewAuthorized } from "../lib/runtime.js";

const sha = "a".repeat(40);
const proof = "b".repeat(64);
const alias = "nexo-approved-fixture.vercel.app";
const token = "c".repeat(64);
const cookie = "__Host-nexo=" + token;
const source = "https://" + BITACORA_V1_REF + ".supabase.co";
const events = [];
const originalFetch = fetch;

before(() => {
  Object.assign(process.env, {
    VERCEL:"1", VERCEL_ENV:"preview", VERCEL_GIT_COMMIT_REF:MIGRATION_BRANCH,
    VERCEL_GIT_COMMIT_SHA:sha, VERCEL_BRANCH_URL:alias,
    NEXO_V1_PREVIEW:"1", NEXO_V1_HOST:alias, NEXO_V1_COMMIT:sha, NEXO_V1_BACKUP_SHA:proof,
    SUPABASE_URL:source, SUPABASE_KEY:"legacy-fixture-only", NEXO_AUTH_KEY:"publishable-fixture",
    NEXO_V1_SERVICE_KEY:"service-fixture-only", BOT_CLAVE:"bot-fixture-only",
  });
  globalThis.fetch = async (input, options) => {
    const url = new URL(input);
    const fn = url.pathname.split("/").at(-1);
    const data = JSON.parse(options.body);
    assert.equal(url.origin, source);
    events.push([fn, data.p_accion]);
    if (fn.startsWith("nexo_v1_")) {
      const key = process.env.NEXO_V1_SERVICE_KEY;
      const headers = new Headers(options.headers);
      assert.equal(headers.get("apikey"), key);
      assert.equal(headers.get("authorization"), key.startsWith("sb_secret_") ? null : "Bearer " + key);
      assert.equal(data.p_respaldo, proof);
    }
    if (fn === "nexo_v1_identidad" && data.p_accion === "estado") return Response.json(true);
    if (fn === "nexo_v1_identidad" && data.p_accion === "resolver") return Response.json(data.p_datos.token === token ? "owner-history" : null);
    if (fn === "web" && data.p_accion === "todas") {
      assert.equal(data.p_datos.usuario, "owner-history");
      return Response.json({apuestas:[{id:1,logo:null,cartera:"bot"}]});
    }
    if (fn === "nexo_v1_comunidad" && data.p_accion === "imagen") return Response.json("data:image/png;base64,AA==");
    if (fn === "nexo_v1_comunidad" && data.p_accion === "feed") return Response.json([]);
    if (fn === "melate" && data.p_accion === "progol_ver") return Response.json([]);
    throw new Error("Operación inesperada en la prueba.");
  };
});
after(() => { globalThis.fetch = originalFetch; });

async function request(handler, { op, host = alias, session = cookie, query = {}, datos = {} } = {}) {
  const out = { headers:{} };
  const req = { method:handler === web ? "POST" : "GET",
    body:{op,datos}, query, headers:{ host, cookie:session, origin:"https://" + host, "content-type":"application/json" } };
  await handler(req,{
    setHeader(name,value){out.headers[name]=value;},
    status(status){out.status=status;return this;},
    json(body){out.body=body;}, send(body){out.body=body;}, end(){},
  });
  return out;
}

test("la consulta sobre V1 exige la rama, commit, alias, destino y respaldo definidos", async () => {
  const req = { headers:{host:alias} };
  assert.equal(migrationPreviewAuthorized(req), true);
  assert.equal(migrationPreviewAuthorized({headers:{host:"otra-preview.vercel.app"}}), false);
  for (const [name,value] of [
    ["NEXO_V1_PREVIEW","0"], ["VERCEL_GIT_COMMIT_SHA","c".repeat(40)],
    ["VERCEL_BRANCH_URL","otro.vercel.app"], ["VERCEL_ENV","production"], ["SUPABASE_URL","https://otro.supabase.co"],
    ["NEXO_V1_BACKUP_SHA",""], ["NEXO_V1_SERVICE_KEY",""],
  ]) {
    const original = process.env[name];
    process.env[name] = value;
    try { assert.equal(migrationPreviewAuthorized(req),false,name); }
    finally { process.env[name] = original; }
  }
  const before = events.length;
  assert.equal((await request(web,{op:"todas",host:"otra-preview.vercel.app"})).status,503);
  assert.equal(events.length,before);
});

test("la clave secreta dedicada se envía solo en apikey", async () => {
  const original = process.env.NEXO_V1_SERVICE_KEY;
  process.env.NEXO_V1_SERVICE_KEY = "sb_secret_fixture";
  try {
    assert.equal((await request(web, { op:"nexo_config" })).body.disponible, true);
  } finally {
    process.env.NEXO_V1_SERVICE_KEY = original;
  }
});

test("V1 solo autoriza consultas del dueño y mantiene sus automatizaciones separadas", async () => {
  assert.deepEqual((await request(web,{op:"nexo_config"})).body,{correo:true,disponible:true,solo_consulta:true});
  assert.equal((await request(web,{op:"todas",session:""})).status,401);
  assert.equal((await request(web,{op:"todas",datos:{usuario:"another"}})).body.apuestas.length,1);
  assert.equal((await request(web,{op:"registrar"})).status,409);
  assert.equal((await request(web,{op:"tema"})).status,409);
  assert.equal((await request(web,{op:"registro"})).status,403);
  assert.equal((await request(web,{op:"feed"})).status,200);
  const photo = await request(img,{query:{id:"1"}});
  assert.equal(photo.status,200);
  assert.match(photo.headers["cache-control"],/no-store/);
  assert.equal((await request(lottery,{session:"",query:{op:"progol"}})).status,401);
  const lab = await request(lottery,{query:{op:"progol"}});
  assert.equal(lab.status,200);
  assert.match(lab.headers["cache-control"],/private, no-store/);
  assert.equal((await request(lottery,{query:{op:"registro"}})).status,409);
  assert.equal((await request(automation)).status,503);
  assert.ok(events.every(([fn]) => !["resultados","comunidad","jugar","bot"].includes(fn)));
});
