import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

const id = "708b8da9-0537-4539-a72d-5e8bdb303be3";
const worker = await readFile(new URL("../sw.js",import.meta.url),"utf8");

test("el Service Worker distingue la recepción, el fallo al mostrar y la apertura", async () => {
  const listeners = new Map(), storage = new Map();
  const origin = "https://beta.example.test";
  let fail = true, options, opened;
  const scope = {
    location:{origin},
    addEventListener:(name,listener)=>listeners.set(name,listener),
    registration:{
      async showNotification(_title,input) {
        if (fail) throw new Error("El sistema bloqueó el aviso");
        options = input;
      },
    },
    clients:{matchAll:async()=>[],openWindow:async url=>{opened=url;}},
  };
  const caches = {open:async()=>({match:async key=>storage.get(key)?.clone(),put:async(key,value)=>storage.set(key,value)})};
  vm.runInNewContext(worker,{self:scope,caches,Response,URL});
  const handle = (name,event) => new Promise((resolve,reject)=>{
    listeners.get(name)({...event,waitUntil:promise=>Promise.resolve(promise).then(resolve,reject)});
  });
  const read = async () => {
    let reply;
    await handle("message",{data:{type:"nexo:push-diagnostico"},ports:[{postMessage:result=>{reply=result;}}]});
    return reply;
  };
  assert.equal((await read()).prueba,undefined);
  const push = {data:{json:()=>({prueba:id,t:"Nexo",u:"/#avisos"})}};
  await assert.rejects(handle("push",push),/bloqueó/);
  assert.equal((await read()).prueba.estado,"error_alerta");
  fail=false;
  await handle("push",push);
  assert.equal((await read()).prueba.estado,"mostrada");
  assert.equal(options.data.prueba,id);
  await handle("notificationclick",{notification:{data:options.data,close(){}}});
  const diagnostic = await read();
  assert.equal(opened,origin+"/#avisos");
  assert.equal(diagnostic.prueba.estado,"abierta");
  assert.equal(diagnostic.prueba.id,id);
  await handle("notificationclick",{notification:{data:{u:"https://outside.example/"},close(){}}});
  assert.equal(opened,origin+"/");
  let change;
  scope.clients.matchAll=async()=>[{postMessage:data=>{ change=data; }}];
  await handle("pushsubscriptionchange",{});
  assert.equal(change.tipo,"suscripcion");
  assert.match(diagnostic.version,/^nexo-shell-\d+$/);
});
