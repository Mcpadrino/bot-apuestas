import { test } from "node:test";
import assert from "node:assert/strict";
import { webRequest, resetPendingReads } from "../app/api.js";

test("una cookie nueva no reutiliza lecturas pendientes de la sesión que salió",async t=>{
  const replies=[];
  t.mock.method(globalThis,"fetch",()=>new Promise(resolve=>replies.push(resolve)));
  const perfil=()=>webRequest("perfil",{token:"nexo-cookie"});
  const a=perfil(), duplicate=perfil();
  assert.equal(replies.length,1);
  resetPendingReads();
  const b=perfil();
  assert.equal(replies.length,2);
  replies[0](Response.json({nombre:"A"}));
  assert.deepEqual(await a,await duplicate);
  const second=perfil();
  replies[1](Response.json({nombre:"B"}));
  assert.deepEqual(await b,{nombre:"B"});
  assert.deepEqual(await second,{nombre:"B"});
  assert.equal(replies.length,2);
});

test("una página HTML con HTTP 200 no confirma una escritura y un error sin JSON conserva su estado",async t=>{
  let status=200;
  t.mock.method(globalThis,"fetch",async()=>new Response("<html>Proxy</html>",{status}));
  await assert.rejects(webRequest("perfil_texto"),/Respuesta incompleta/);
  status=401;
  await assert.rejects(webRequest("perfil"),{status:401});
});
