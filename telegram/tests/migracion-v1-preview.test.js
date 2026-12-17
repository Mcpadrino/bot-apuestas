import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import web from "../api/web.js";
import img from "../api/img.js";
import lottery from "../api/melate.js";
import automation from "../api/automatizacion.js";
import { BETA_BRANCH, BETA_HOST, BITACORA_V1_REF, FASE5_BRANCH, FASE7_BRANCH, MIGRATION_BRANCH, migrationPreviewAuthorized, personalPreviewAuthorized } from "../lib/runtime.js";
import { themePatch } from "../app/personal-settings.js";

const sha = "a".repeat(40);
const proof = "b".repeat(64);
const alias = "nexo-approved-fixture.vercel.app";
const token = "c".repeat(64);
const photoPost = "e6af6d90-422d-4453-bddd-1c951d526b55";
const cookie = "__Host-nexo=" + token;
const source = "https://" + BITACORA_V1_REF + ".supabase.co";
const events = [];
let personalAllowed = false;
let mediaAllowed = false;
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
    if (fn === "nexo_v1_identidad" && data.p_accion === "salir") return Response.json(true);
    if (fn === "nexo_v1_identidad" && data.p_accion === "estado") return Response.json(true);
    if (fn === "nexo_v1_identidad" && data.p_accion === "resolver") return Response.json(data.p_datos.token === token ? "owner-history" : null);
    if (fn === "web" && data.p_accion === "todas") {
      assert.equal(data.p_datos.usuario, "owner-history");
      return Response.json({apuestas:[{id:1,logo:null,cartera:"bot"}]});
    }
    if (fn === "nexo_v1_comunidad" && data.p_accion === "imagen") return Response.json("data:image/png;base64,AA==");
    if (fn === "nexo_v1_comunidad" && data.p_accion === "feed") return Response.json([{mio:true}, {mio:false}]);
    if (fn === "nexo_fase5_avisos") {
      assert.equal(data.p_respaldo, proof);
      assert.equal(data.p_datos.token, token);
      assert.equal(data.p_datos.usuario, undefined);
      if (data.p_accion === "bandeja_leer") {
        assert.match(data.p_datos.id, /^(9223372036854775807|social:[a-f0-9-]{36})$/);
        return Response.json({ ok:true });
      }
      return Response.json({}, { status:403 });
    }
    if (fn === "nexo_fase5_publicaciones") {
      assert.equal(data.p_respaldo, proof);
      assert.equal(data.p_datos.token, token);
      assert.equal(data.p_datos.usuario, undefined);
      assert.equal(data.p_datos.auth_id, undefined);
      if (data.p_accion === "foto") return Response.json(data.p_datos.id === photoPost ? "/9j/" : null);
      if (data.p_accion === "publicaciones_nexo") return Response.json({ lista:[], siguiente:null, permisos:[] });
      if (data.p_accion === "publicar_permanente") {
        assert.equal(data.p_datos.enlace, "https://example.test/nota");
        return Response.json({ id:data.p_datos.id });
      }
      return Response.json({}, { status:403 });
    }
    if (fn === "nexo_fase5_comentarios") {
      assert.equal(data.p_respaldo, proof);
      assert.equal(data.p_datos.token, token);
      assert.equal(data.p_datos.auth_id, undefined);
      return Response.json({ id:data.p_datos.id });
    }
    if (fn === "nexo_fase5_social") {
      assert.equal(data.p_respaldo, proof);
      assert.equal(data.p_datos.token, token);
      assert.equal(data.p_datos.auth_id, undefined);
      assert.equal(data.p_datos.usuario, undefined);
      if (data.p_accion === "imagen_historica") return Response.json(null);
      if (data.p_accion === "social_personas") return Response.json({ lista:[], siguiente:null });
      return Response.json({}, { status:403 });
    }
    if (fn === "nexo_fase7_experiencia") {
      assert.equal(data.p_datos.token, token);
      assert.equal(data.p_datos.usuario, undefined);
      assert.equal(data.p_datos.auth_id, undefined);
      return Response.json({ experiencia_visual:data.p_datos.experiencia ?? null });
    }
    if (fn === "nexo_fase8_bitacora") {
      assert.equal(data.p_respaldo, proof);
      assert.equal(data.p_datos.token, token);
      assert.equal(data.p_datos.titular, undefined);
      assert.equal(data.p_datos.usuario, undefined);
      if (data.p_accion === "crear") return Response.json({ id:data.p_datos.id, version:1 });
      return Response.json({ conflicto:true });
    }
    if (fn === "nexo_fase8_interacciones") {
      assert.equal(data.p_datos.token, token);
      assert.equal(data.p_datos.autor, undefined);
      return Response.json({ id:data.p_datos.id });
    }
    if (fn === "nexo_fase8_push") {
      assert.equal(data.p_datos.token,token);
      assert.equal(data.p_datos.titular,undefined);
      return Response.json({ dispositivos:[],tipos:[] });
    }
    if (fn === "nexo_progol_operacion") {
      assert.equal(data.p_respaldo,proof);
      assert.equal(data.p_accion,"guardar");
      assert.deepEqual(data.p_datos,{juego:"progol",concurso:42,datos:{}});
      return Response.json({cambios:1});
    }
    if (fn === "nexo_fase8_invitados") {
      assert.equal(data.p_respaldo,proof);
      if (data.p_accion==="perfil" && data.p_datos.token==="d".repeat(64)) return Response.json({invitado:true,nombre:"Invitada",privado:true});
      if (data.p_accion==="administracion" && data.p_datos.token===token) return Response.json({invitaciones:[],cuentas:[]});
      return Response.json(null);
    }
    if (fn === "nexo_beta_bitacora") {
      assert.equal(data.p_respaldo,proof);
      assert.equal(data.p_datos.token,"d".repeat(64));
      assert.equal(data.p_datos.titular,undefined);
      assert.equal(data.p_datos.usuario,undefined);
      return Response.json(data.p_accion==="permiso" ? true : {registros:[],permisos:["leer"]});
    }
    if (fn === "nexo_fase5_personal") {
      assert.equal(data.p_respaldo, proof);
      assert.equal(data.p_datos.token, token);
      assert.equal(data.p_datos.usuario, undefined);
      if (data.p_accion === "leer") return Response.json({
        capacidades: personalAllowed ? ["perfil_texto", "tema", "fav", ...(mediaAllowed ? ["avatar", "portada"] : [])] : [],
        personal: { perfil:{ nombre:"Mi nombre", bio:"Mi biografía" }, tema:{ acento:null }, equipo_fav:null },
      });
      if (!personalAllowed) return Response.json({}, { status:403 });
      if (data.p_accion === "perfil_texto") {
        assert.deepEqual(data.p_datos.cambio, { nombre:"Nombre válido", bio:"", frase:"" });
      }
      return Response.json(data.p_accion === "fav" ? {equipo_fav:null} : {ok:true});
    }
    if (fn === "nexo_fase5_medios") {
      assert.equal(data.p_datos.token, token);
      assert.equal(data.p_datos.usuario, undefined);
      assert.ok(mediaAllowed);
      return Response.json(data.p_accion === "leer" ? { avatar:null } : { ok:true });
    }
    if (fn === "mas" && data.p_accion === "perfil") {
      return Response.json({ nombre:"Nombre histórico", tema:{ modo:"auto", acento:"#110011" }, equipo_fav:{ k:"1.5" } });
    }
    if (fn === "mas" && data.p_accion === "lineas2") return Response.json([{
      evento:"fixture", partido:"Equipo Azul vs Equipo Rojo", seleccion:"Equipo Azul", deporte:"soccer",
      mercado:"h2h", inicio:new Date(Date.now() + 3600e3).toISOString(), minima:1.9,
      serie:[[new Date().toISOString(), 0.55]],
    }]);
    if (fn === "perfiles" && data.p_accion === "ver") {
      return Response.json({ mio: data.p_datos.uid === "own", nombre:"Perfil histórico", perfil:{ bio:"Histórica" } });
    }
    if (fn === "perfiles" && data.p_accion === "avatares") return Response.json({ own:{yo:true}, other:{yo:false} });
    if (fn === "melate" && data.p_accion === "progol_ver") return Response.json([]);
    throw new Error("Operación inesperada en la prueba.");
  };
});

test("Nexo Social exige flags aprobados y limita las rutas históricas al propietario cuando se activa", async () => {
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  process.env.VERCEL_GIT_COMMIT_REF = FASE5_BRANCH;
  process.env.NEXO_FASE5_PERSONAL = "1";
  const id = "e6af6d90-422d-4453-bddd-1c951d526b55";
  try {
    assert.equal((await request(web, { op:"social_perfil_leer" })).status,409);
    process.env.NEXO_FASE5_SOCIAL = "1";
    assert.equal((await request(web, { op:"social_perfil_leer" })).status,409);
    process.env.NEXO_FASE5_PUBLICACIONES = "1";
    assert.equal((await request(web, { op:"social_perfil_leer", session:"" })).status,401);
    assert.equal((await request(web, { op:"social_perfil_leer", host:"otro.vercel.app" })).status,503);
    assert.equal((await request(web, { op:"social_moderar", datos:{ id, modo:"ocultado" } })).status,403);
    assert.equal((await request(web, { op:"social_perfil_guardar", datos:{ consulta:"Hola<script>", privado:true, descubrible:false } })).status,400);
    assert.equal((await request(web, { op:"social_personas", datos:{ modo:"buscar", consulta:"al", usuario:"otro", auth_id:"otro" } })).status,200);
    assert.equal((await request(web, { op:"publicaciones_nexo", datos:{ modo:"perfil", perfil:"inválido" } })).status,400);
    assert.equal((await request(web, { op:"perfil" })).body.social,true);
    assert.deepEqual((await request(web, { op:"avatares" })).body,{ own:{yo:true} });
    assert.deepEqual((await request(web, { op:"feed" })).body,[{mio:true}]);
    assert.equal((await request(web, { op:"perfil_ver", datos:{ uid:"other" } })).status,404);
    assert.equal((await request(img, { query:{ id:"1" } })).status,404);
    assert.notEqual(process.env.NEXO_FASE8_SOCIAL_INVITADOS,"1");
    const picture=await request(img,{query:{post:photoPost}});
    assert.equal(picture.status,200);
    assert.equal(picture.headers["cache-control"],"private, no-store");
    assert.equal(picture.headers["content-type"],"image/jpeg");
    assert.equal((await request(img,{query:{post:photoPost},session:"__Host-nexo="+"d".repeat(64)})).status,404);
    assert.equal((await request(img,{query:{post:photoPost},session:""})).status,401);
    assert.equal((await request(img,{query:{post:photoPost},host:"otro.vercel.app"})).status,503);
    assert.equal((await request(img,{query:{post:"986dd7e3-c435-4644-8338-e96b5d6d0b70"}})).status,404);
    process.env.NEXO_FASE5_AVISOS = "1";
    assert.equal((await request(web, { op:"bandeja_leer", datos:{ id:"social:" + id } })).status,200);
    assert.equal((await request(web, { op:"bandeja_leer", datos:{ id:"social:no" } })).status,400);
  } finally {
    for (const key of ["NEXO_FASE5_PERSONAL","NEXO_FASE5_SOCIAL","NEXO_FASE5_PUBLICACIONES","NEXO_FASE5_AVISOS"]) delete process.env[key];
    process.env.VERCEL_GIT_COMMIT_REF = branch;
  }
});
after(() => { globalThis.fetch = originalFetch; });

async function request(handler, { op, host = alias, origin = "https://" + host, session = cookie, query = {}, datos = {} } = {}) {
  const out = { headers:{} };
  const req = { method:handler === web ? "POST" : "GET",
    body:{op,datos}, query, headers:{ host, cookie:session, origin, "content-type":"application/json" } };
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

test("el Comparador histórico lee señales sin guardar cotizaciones ni enviar avisos", async () => {
  const start = events.length;
  assert.equal((await request(web, { op:"conviene", session:"" })).status, 401);
  assert.equal((await request(web, { op:"checar", host:"otro.vercel.app" })).status, 503);
  const signal = await request(web, { op:"conviene" });
  assert.equal(signal.status, 200);
  assert.equal(signal.body.partidos[0].evento, "fixture");
  assert.deepEqual(signal.body.cotizaciones, []);
  const result = await request(web, { op:"checar", datos:{ texto:"Equipo Azul +110", casa:"Caliente" } });
  assert.equal(result.status, 200);
  assert.equal(result.body.casa, null);
  assert.equal(result.body.ops[0].titulo, "Igual o superior al umbral");
  for (const op of ["cotizar", "votar", "registrar", "cerrar", "mov_crear", "mov_anular", "borrar"]) {
    assert.equal((await request(web, { op })).status, 409, op);
  }
  assert.ok(events.slice(start).every(([fn, op]) => (fn === "nexo_v1_identidad" && op === "resolver")
    || (fn === "mas" && op === "lineas2") || op === "avisos_get"));
});

test("Bitácora personal exige despliegue Beta autorizado, sesión, activación y datos válidos", async () => {
  const override = { VERCEL_GIT_COMMIT_REF:BETA_BRANCH, VERCEL_BRANCH_URL:BETA_HOST, NEXO_V1_HOST:BETA_HOST };
  const saved = Object.fromEntries([...Object.keys(override),"NEXO_FASE8_BITACORA"].map(k => [k,process.env[k]]));
  Object.assign(process.env, override);
  try {
    const id = "37ded3e8-44d8-49db-ba0c-e71015a69f8e";
    const send = (datos, options) => request(web,{ op:"bitacora_personal", host:BETA_HOST, datos, ...options });
    const record = { accion:"crear", id, concepto:"Registro", fecha:"2026-12-12", monto:55, cuota:2, titular:"otra-cuenta" };
    assert.equal((await send(record)).status,409);
    assert.equal((await request(web,{op:"nexo_config",host:BETA_HOST})).body.bitacora_personal,undefined);
    process.env.NEXO_FASE8_BITACORA = "1";
    assert.equal((await request(web,{op:"nexo_config",host:BETA_HOST})).body.bitacora_personal,true);
    assert.equal((await send(record,{session:""})).status,401);
    assert.equal((await send(record,{host:alias})).status,503);
    assert.equal((await send({...record,monto:10.009})).status,400);
    assert.equal((await send({...record,cuota:null})).status,400);
    assert.equal((await send({...record,accion:"archivar",version:1,archivado:"false"})).status,400);
    assert.deepEqual((await send(record)).body,{id,version:1});
    assert.equal((await send({accion:"resultado",id,version:1,resultado:"nula"})).status,409);
  } finally {
    for (const [k,v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("historias y reacciones requieren su propia bandera y no aceptan un autor del cliente", async () => {
  const override = { VERCEL_GIT_COMMIT_REF:BETA_BRANCH, VERCEL_BRANCH_URL:BETA_HOST, NEXO_V1_HOST:BETA_HOST,
    NEXO_FASE5_PERSONAL:"1", NEXO_FASE5_PUBLICACIONES:"1", NEXO_FASE5_SOCIAL:"1" };
  const saved = Object.fromEntries([...Object.keys(override),"NEXO_FASE8_INTERACCIONES"].map(k => [k,process.env[k]]));
  Object.assign(process.env,override);
  try {
    const id = "37ded3e8-44d8-49db-ba0c-e71015a69f8e";
    const send = (datos, options) => request(web,{ op:"interacciones", host:BETA_HOST, datos, ...options });
    assert.equal((await send({accion:"reaccionar",id,activa:true})).status,409);
    process.env.NEXO_FASE8_INTERACCIONES = "1";
    assert.equal((await send({accion:"reaccionar",id,activa:true},{session:""})).status,401);
    assert.equal((await send({accion:"reaccionar",id,activa:"sí"})).status,400);
    assert.equal((await send({accion:"publicar",id,texto:"Historia",visibilidad:"comunidad"})).status,400);
    assert.deepEqual((await send({accion:"publicar",id,texto:"Historia",visibilidad:"privada",autor:"otro"})).body,{id});
  } finally {
    for (const [k,v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("el Web Push propio solo acepta sesiones y trabajadores en el alias Beta autorizado", async () => {
  const override = { VERCEL_GIT_COMMIT_REF:BETA_BRANCH, VERCEL_BRANCH_URL:BETA_HOST, NEXO_V1_HOST:BETA_HOST,
    NEXO_FASE8_PUSH_PUBLIC:"p".repeat(87),NEXO_FASE8_PUSH_PRIVATE:"s".repeat(43),
    NEXO_FASE8_PUSH_ENVIO:"1",NEXO_FASE8_PUSH_JOB:"t".repeat(32) };
  const saved = Object.fromEntries([...Object.keys(override),"NEXO_FASE8_PUSH"].map(k=>[k,process.env[k]]));
  Object.assign(process.env,override);
  try {
    const send = (datos, options) => request(web,{op:"push_nexo",host:BETA_HOST,datos,...options});
    assert.equal((await send({accion:"estado"})).status,409);
    process.env.NEXO_FASE8_PUSH = "1";
    assert.equal((await send({accion:"estado"},{session:""})).status,401);
    assert.equal((await send({accion:"estado"},{host:alias})).status,503);
    assert.equal((await send({accion:"preferencias",tipos:["importe"],zona:"UTC",desde:null,hasta:null})).status,400);
    const result = await send({accion:"estado",titular:"otra"});
    assert.equal(result.body.llave,override.NEXO_FASE8_PUSH_PUBLIC);
    assert.equal(JSON.stringify(result.body).includes(override.NEXO_FASE8_PUSH_PRIVATE),false);
    const start = events.length;
    const logout = await request(web,{op:"salir",host:BETA_HOST,datos:{dispositivo:"708b8da9-0537-4539-a72d-5e8bdb303be3",titular:"otra"}});
    assert.equal(logout.status,200);
    const calls = events.slice(start).filter(([,op])=>op==="baja" || op==="salir");
    assert.deepEqual(calls.slice(0,2),[["nexo_fase8_push","baja"],["nexo_v1_identidad","salir"]]);
    const reply = { code:null };
    await automation({method:"POST",headers:{host:BETA_HOST},body:{op:"nexo_push"}},{
      setHeader(){},status(code){reply.code=code;return this;},json(){},
    });
    assert.equal(reply.code,401);
  } finally {
    for (const [k,v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("las invitaciones separan identidades de Bitácora y el escritor Progol exige activación y clave", async () => {
  const override={VERCEL_GIT_COMMIT_REF:BETA_BRANCH,VERCEL_BRANCH_URL:BETA_HOST,NEXO_V1_HOST:BETA_HOST,
    NEXO_FASE8_INVITACIONES:"1",NEXO_FASE8_ALTAS_INVITADOS:"1",NEXO_JOB_KEY:"q".repeat(36)};
  const saved=Object.fromEntries([...Object.keys(override),"NEXO_PROGOL_OPERATIVO","NEXO_FASE8_BITACORA",
    "NEXO_FASE8_BITACORA_INVITADOS"].map(name=>[name,process.env[name]]));
  Object.assign(process.env,override);
  const account="__Host-nexo="+"d".repeat(64);
  const call=(op,options={})=>request(web,{op,host:BETA_HOST,...options});
  const progol=async (key,host=BETA_HOST) => {
    const output={};
    await automation({method:"POST",headers:{host,"x-nexo-job-key":key},
      body:{op:"progol_guardar",datos:{juego:"progol",concurso:42,datos:{}}}},
    {setHeader(){},status(value){output.status=value;return this;},json(value){output.body=value;}});
    return output;
  };
  try {
    assert.equal((await call("nexo_config")).body.beta_invitaciones,true);
    assert.equal((await call("registro",{origin:"https://otro.example.test"})).status,403);
    assert.equal((await call("perfil",{session:account})).body.capacidades_personales.includes("social_moderar"),false);
    const start=events.length;
    assert.deepEqual((await call("todas",{session:account})).body,{invitado:true,nombre:"Invitada"});
    for (const op of ["movimientos","feed","perfil_ver","social_moderar","push_nexo","invitaciones","bitacora_personal"]) {
      assert.equal((await call(op,{session:account,datos:{usuario:"owner-history",accion:"administracion"}})).status,403);
    }
    assert.ok(events.slice(start).every(([fn])=>["nexo_v1_identidad","nexo_fase8_invitados"].includes(fn)));
    process.env.NEXO_FASE8_BITACORA="1";
    process.env.NEXO_FASE8_BITACORA_INVITADOS="1";
    assert.equal((await call("todas",{session:account})).body.bitacora,true);
    const own=await call("bitacora_personal",{session:account,datos:{accion:"listar",archivado:false,titular:"otro"}});
    assert.deepEqual(own.body,{registros:[],permisos:["leer"]});
    assert.equal((await call("invitaciones",{datos:{accion:"administracion"}})).status,200);
    assert.equal((await progol(override.NEXO_JOB_KEY)).status,503);
    process.env.NEXO_PROGOL_OPERATIVO="1";
    assert.equal((await progol("otra")).status,401);
    assert.equal((await progol(override.NEXO_JOB_KEY,alias)).status,503);
    assert.deepEqual(await progol(override.NEXO_JOB_KEY),{status:200,body:{cambios:1}});
  } finally {
    for (const [name,value] of Object.entries(saved)) {
      if (value===undefined) delete process.env[name];
      else process.env[name]=value;
    }
  }
});

test("Beta exige su alias fijo y preserva el acceso a preferencias por permiso individual", async () => {
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(vercel.git.deploymentEnabled[BETA_BRANCH], false);
  const override = {
    VERCEL_GIT_COMMIT_REF:BETA_BRANCH, VERCEL_BRANCH_URL:BETA_HOST, NEXO_V1_HOST:BETA_HOST,
    NEXO_FASE5_PERSONAL:"1", NEXO_FASE7_EXPERIENCIA:"1",
  };
  const original = Object.fromEntries(Object.keys(override).map(key => [key, process.env[key]]));
  Object.assign(process.env, override);
  try {
    assert.equal(personalPreviewAuthorized({headers:{host:BETA_HOST}}), true);
    assert.equal((await request(web, { op:"nexo_config", host:BETA_HOST })).body.disponible, true);
    assert.equal((await request(web, { op:"nexo_config", host:alias })).body.disponible, false);
    assert.equal((await request(web, { op:"perfil", host:BETA_HOST })).body.experiencia_sincronizable, undefined);
    personalAllowed = true;
    assert.equal((await request(web, { op:"perfil", host:BETA_HOST })).body.experiencia_sincronizable, true);
    process.env.VERCEL_BRANCH_URL = process.env.NEXO_V1_HOST = alias;
    assert.equal(migrationPreviewAuthorized({headers:{host:alias}}), false);
    process.env.VERCEL_BRANCH_URL = process.env.NEXO_V1_HOST = BETA_HOST;
    for (const [key,value] of [
      ["VERCEL_GIT_COMMIT_SHA", "c".repeat(40)], ["VERCEL_GIT_COMMIT_REF", "nexo/beta-prueba"],
      ["VERCEL_ENV", "production"], ["NEXO_V1_SERVICE_KEY", ""],
    ]) {
      const previous = process.env[key];
      process.env[key] = value;
      try { assert.equal(migrationPreviewAuthorized({headers:{host:BETA_HOST}}), false, key); }
      finally { process.env[key] = previous; }
    }
  } finally {
    personalAllowed = false;
    for (const [key,value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Liquid admite la rama de integración con alias, commit y credenciales aprobados", async () => {
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  const secret = process.env.NEXO_V1_SERVICE_KEY;
  process.env.NEXO_FASE5_PERSONAL = "1";
  try {
    for (const ref of ["nexo/fase6-liquid", FASE7_BRANCH + "-otro", "main"]) {
      process.env.VERCEL_GIT_COMMIT_REF = ref;
      assert.equal(personalPreviewAuthorized({headers:{host:alias}}), false);
      assert.equal((await request(web,{op:"nexo_config"})).body.disponible, false);
    }
    process.env.VERCEL_GIT_COMMIT_REF = FASE7_BRANCH;
    assert.equal(personalPreviewAuthorized({headers:{host:alias}}), true);
    assert.equal((await request(web,{op:"nexo_config"})).body.disponible, true);
    assert.equal((await request(web,{op:"registro"})).status, 403);
    assert.equal((await request(web,{op:"perfil",host:"otro.vercel.app"})).status, 503);
    delete process.env.NEXO_V1_SERVICE_KEY;
    assert.equal((await request(web,{op:"nexo_config"})).body.disponible, false);
  } finally {
    process.env.VERCEL_GIT_COMMIT_REF = branch;
    process.env.NEXO_V1_SERVICE_KEY = secret;
    delete process.env.NEXO_FASE5_PERSONAL;
  }
});

test("la selección visual de cuenta requiere su propio despliegue habilitado y una preferencia explícita", async () => {
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  process.env.VERCEL_GIT_COMMIT_REF = FASE7_BRANCH;
  process.env.NEXO_FASE5_PERSONAL = "1";
  const experiencia = { v:2, experiencia:"nexo-editorial", origen:"usuario", ambiente:null, material:"solido", nivel:null, fx:null };
  try {
    assert.equal((await request(web,{op:"experiencia",datos:{experiencia}})).status, 409);
    process.env.NEXO_FASE7_EXPERIENCIA = "1";
    assert.equal((await request(web,{op:"experiencia",session:"",datos:{experiencia}})).status, 401);
    for (const invalido of [{...experiencia, origen:"auto"}, {...experiencia, experiencia:"editorial"}, {...experiencia, nivel:"ligero"}, {...experiencia, secreto:"dato"}]) {
      assert.equal((await request(web,{op:"experiencia",datos:{experiencia:invalido}})).status, 400);
    }
    const saved = await request(web,{op:"experiencia",datos:{experiencia, usuario:"otro", auth_id:"otro"}});
    assert.deepEqual(saved.body, { experiencia_visual:experiencia });
    personalAllowed = true;
    const profile = await request(web,{op:"perfil"});
    assert.equal(profile.body.experiencia_sincronizable, true);
    assert.equal(profile.body.experiencia_visual, null);
    process.env.VERCEL_GIT_COMMIT_REF = FASE5_BRANCH;
    assert.equal((await request(web,{op:"experiencia",datos:{experiencia}})).status, 409);
  } finally {
    process.env.VERCEL_GIT_COMMIT_REF = branch;
    delete process.env.NEXO_FASE5_PERSONAL;
    delete process.env.NEXO_FASE7_EXPERIENCIA;
    personalAllowed = false;
  }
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

test("Fase 5 limita las escrituras al Preview autorizado y separa cada permiso", async () => {
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  process.env.VERCEL_GIT_COMMIT_REF = FASE5_BRANCH;
  try {
    assert.equal(migrationPreviewAuthorized({headers:{host:alias}}),true);
    assert.equal((await request(web,{op:"tema"})).status,409);
    const legacyProfile = (await request(web,{op:"perfil"})).body;
    assert.equal(legacyProfile.nombre,"Nombre histórico");
    assert.deepEqual(legacyProfile.capacidades_personales,[]);
    process.env.NEXO_FASE5_PERSONAL = "1";
    const validTheme = { tema:{ modo:"claro", acento:null } };
    assert.equal((await request(web,{op:"tema",datos:validTheme,host:"otro.vercel.app"})).status,503);
    assert.equal((await request(web,{op:"tema",datos:validTheme,origin:"https://otro.vercel.app"})).status,403);
    assert.equal((await request(web,{op:"tema",datos:validTheme,session:""})).status,401);
    assert.equal((await request(web,{op:"tema",datos:validTheme})).status,403);
    assert.equal((await request(web,{op:"avatar",datos:{imagen:null}})).status,403);
    const otherProfile = (await request(web,{op:"perfil_ver",datos:{uid:"other"}})).body;
    assert.equal(otherProfile.perfil.bio,"Histórica");
    assert.equal(otherProfile.capacidades_personales,undefined);
    personalAllowed = true;
    assert.equal((await request(web,{op:"tema",datos:{tema:{modo:"inválido"}}})).status,400);
    assert.equal((await request(web,{op:"tema",datos:{tema:{inicio:[{ruta:"mía"}]}}})).status,400);
    assert.equal((await request(web,{op:"perfil_texto",datos:{perfil:{nombre:"Nombre válido",bio:"",frase:"",mostrar_dinero:true}}})).status,400);
    assert.equal((await request(web,{op:"perfil_texto",datos:{usuario:"otro",perfil:{nombre:"Nombre válido",bio:"",frase:""}}})).status,200);
    assert.equal((await request(web,{op:"tema",datos:validTheme})).status,200);
    assert.equal((await request(web,{op:"avatar",datos:{imagen:null}})).status,403);
    assert.equal((await request(web,{op:"perfil_ver",datos:{uid:"own"}})).body.perfil.bio,"Mi biografía");
    mediaAllowed = true;
    assert.equal((await request(web,{op:"avatar",datos:{imagen:"data:image/svg+xml;base64,AA=="}})).status,400);
    assert.equal((await request(web,{op:"portada",datos:{imagen:null}})).status,200);
    assert.deepEqual((await request(web,{op:"fav",datos:{k:""}})).body,{equipo_fav:null});
    assert.equal((await request(web,{op:"registrar"})).status,409);
    assert.equal((await request(web,{op:"publicar"})).status,409);
    const mine = (await request(web,{op:"perfil",datos:{usuario:"otro"}})).body;
    assert.deepEqual(mine.tema,{modo:"auto",acento:null});
    assert.equal(mine.equipo_fav,null);
    assert.equal((await request(web,{op:"perfil_ver",datos:{uid:"own"}})).body.perfil.bio,"Mi biografía");
    assert.equal((await request(web,{op:"perfil_ver",datos:{uid:"own"}})).body.foto,null);
  } finally {
    delete process.env.NEXO_FASE5_PERSONAL;
    process.env.VERCEL_GIT_COMMIT_REF = branch;
    personalAllowed = false;
    mediaAllowed = false;
  }
});

test("la sincronización guarda solo preferencias modificadas, también si se limpian", () => {
  assert.deepEqual(themePatch(
    { modo:"oscuro", acento:"#5b6cff", inicio:["hoy"], futuro:true },
    { modo:"oscuro", acento:null, inicio:null, futuro:false },
  ), { acento:null, inicio:null });
});

test("los avisos requieren el Preview exacto y la autorización propia de cada escritura", async () => {
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  process.env.VERCEL_GIT_COMMIT_REF = FASE5_BRANCH;
  process.env.NEXO_FASE5_PERSONAL = "1";
  try {
    assert.equal((await request(web, { op:"bandeja_leer_todo" })).status,409);
    process.env.NEXO_FASE5_AVISOS = "1";
    assert.equal((await request(web, { op:"bandeja_leer_todo", session:"" })).status,401);
    assert.equal((await request(web, { op:"bandeja_leer_todo", host:"otro.vercel.app" })).status,503);
    assert.equal((await request(web, { op:"bandeja_leer_todo" })).status,403);
    assert.equal((await request(web, { op:"bandeja_leer", datos:{ id:"9223372036854775808" } })).status,400);
    assert.equal((await request(web, { op:"bandeja_leer", datos:{ id:9007199254740992 } })).status,400);
    const marked = await request(web, { op:"bandeja_leer", datos:{ id:"9223372036854775807", usuario:"another" } });
    assert.equal(marked.status,200);
    assert.match(marked.headers["Cache-Control"] || marked.headers["cache-control"], /no-store/);
  } finally {
    delete process.env.NEXO_FASE5_AVISOS;
    delete process.env.NEXO_FASE5_PERSONAL;
    process.env.VERCEL_GIT_COMMIT_REF = branch;
  }
});

test("las publicaciones permanentes conservan la guardia del Preview y validan enlaces, cursor y propietario", async () => {
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  process.env.VERCEL_GIT_COMMIT_REF = FASE5_BRANCH;
  process.env.NEXO_FASE5_PERSONAL = "1";
  try {
    assert.equal((await request(web, { op:"publicaciones_nexo" })).status,409);
    process.env.NEXO_FASE5_PUBLICACIONES = "1";
    assert.equal((await request(web, { op:"publicaciones_nexo", session:"" })).status,401);
    assert.equal((await request(web, { op:"publicaciones_nexo", host:"otro.vercel.app" })).status,503);
    assert.equal((await request(web, { op:"publicaciones_nexo", datos:{ cursor:{ id:"invalid" } } })).status,400);
    const id = "e6af6d90-422d-4453-bddd-1c951d526b55";
    const datos = { id, texto:"Texto de prueba", enlace:"https://example.test/nota", visibilidad:"privada" };
    for (const enlace of ["javascript:alert(1)", "https://usuario@example.test/", "https:///example.test/"]) {
      assert.equal((await request(web, { op:"publicar_permanente", datos:{ ...datos, enlace } })).status,400);
    }
    const post = await request(web, { op:"publicar_permanente", datos:{ ...datos, usuario:"otro", auth_id:"otra-uuid" } });
    assert.equal(post.status,200);
    assert.deepEqual(post.body,{ id });
    assert.equal((await request(web, { op:"archivar_publicacion", datos:{id,version:1} })).status,403);
    assert.equal((await request(web, { op:"comentarios_nexo" })).status,409);
    process.env.NEXO_FASE5_COMENTARIOS = "1";
    const comment = { id, publicacion:id, padre:"bb02307c-0ce5-46ab-b8b8-d893ced2ba4c", texto:"Respuesta" };
    assert.equal((await request(web, { op:"comentar", datos:{ ...comment, padre:"inválido" } })).status,400);
    assert.equal((await request(web, { op:"comentar", datos:{ ...comment, auth_id:"otra-uuid" } })).status,200);
    assert.equal((await request(web, { op:"publicar" })).status,409);
  } finally {
    delete process.env.NEXO_FASE5_COMENTARIOS;
    delete process.env.NEXO_FASE5_PUBLICACIONES;
    delete process.env.NEXO_FASE5_PERSONAL;
    process.env.VERCEL_GIT_COMMIT_REF = branch;
  }
});
