import assert from "node:assert/strict";
import { test } from "node:test";
import { deliverPush, drainBatch, notificationPayload } from "../lib/push-nexo.js";
import { favoriteTeamEvents } from "../lib/push-eventos.js";

const id = "708b8da9-0537-4539-a72d-5e8bdb303be3";
const item = { tipo:"comentario", aviso:id, llave:"social:"+id, texto:"Contenido privado", monto:"$850",
  endpoint:"https://fcm.googleapis.com/fcm/send/fixture", p256dh:Buffer.concat([Buffer.from([4]),Buffer.alloc(64)]).toString("base64url"),
  auth:Buffer.alloc(16).toString("base64url") };

test("un fallo de confirmación no abandona el lote ni repite entregas en la misma ejecución",async()=>{
  const batch=Array.from({length:12},(_,despacho)=>({...item,despacho}));
  const delivered=[], confirmed=[];
  await assert.rejects(drainBatch(batch,async entry=>{
    delivered.push(entry.despacho);
    return {estado:"enviado",http:201};
  },async receipt=>{
    if (receipt.despacho===1) throw new Error("sin conexión");
    confirmed.push(receipt.despacho);
  }),/sin confirmar/);
  assert.deepEqual(delivered,batch.map(entry=>entry.despacho));
  assert.deepEqual(confirmed,delivered.filter(n=>n!==1));
});

test("Push transmite aviso genérico y abre el destino autorizado sin incluir valores privados", async () => {
  assert.equal(notificationPayload(item).u,"/?push="+id+"#inicio");
  assert.equal(notificationPayload({...item,tipo:"movimiento"}),null);
  assert.deepEqual(await deliverPush(item,async (_sub,body,options) => {
    assert.equal(body.includes("Contenido privado"),false);
    assert.equal(body.includes("$850"),false);
    assert.match(options.topic,/^[A-Za-z0-9_-]{32}$/);
    return {statusCode:201};
  }),{estado:"enviado",http:201});
});

test("Push descarta destinos desconocidos, revoca expirados y reintenta fallos transitorios", async () => {
  const noSend = async () => assert.fail("Se llamó al proveedor.");
  const fail = statusCode => async () => { throw { statusCode }; };
  assert.deepEqual(await deliverPush({...item,endpoint:"https://example.test/send"},noSend),{estado:"descartar",http:null});
  assert.deepEqual(await deliverPush(item,fail(410)),{estado:"expirado",http:410});
  assert.deepEqual(await deliverPush(item,fail(429)),{estado:"reintentar",http:429});
  assert.deepEqual(await deliverPush(item,fail(400)),{estado:"descartar",http:400});
});

test("una prueba conserva su identificador y exige un HTTP real para registrar aceptación", async () => {
  const testItem = {...item,tipo:"prueba",llave:"prueba:"+id};
  assert.equal(notificationPayload(testItem).prueba,id);
  assert.deepEqual(await deliverPush(testItem,async (_sub,_body,options) => {
    assert.equal(options.urgency,"high");
    assert.equal(options.TTL,120);
  }),{estado:"reintentar",http:null});
});

test("el productor de resultados solo admite marcadores finales recientes del equipo identificado", async () => {
  const date = "2026-12-13T00:00:00Z";
  const match = (id, team, completed, time = date) => ({
    id, date:time,
    competitions:[{status:{type:{state:"post",completed}},competitors:[
      {team:{id:team},score:{value:0}}, {team:{id:"324"},score:"1"},
    ]}],
  });
  const read = async (url, init) => {
    assert.equal(url,"https://site.api.espn.com/apis/site/v2/sports/soccer/mex.1/teams/227/schedule");
    assert.equal(init.redirect,"error");
    return {ok:true,json:async()=>({events:[
      match("101","227",true),match("102","330",true),match("103","227",false),
      match("104","227",true,"2026-12-01T00:00:00Z"), null,
    ]})};
  };
  assert.deepEqual(await favoriteTeamEvents({tipo:"resultado",equipo:"227",ruta:"soccer/mex.1"},read,Date.parse(date)+3600000),[{id:"101"}]);
  assert.equal(await favoriteTeamEvents({tipo:"resultado",equipo:"../227",ruta:"soccer/mex.1"},read),null);
});

test("el productor de noticias requiere una etiqueta oficial y un enlace de ESPN", async () => {
  const published = "2026-12-13T00:00:00Z";
  const origin = "https://www.espn.com.mx/futbol/nota/_/id/101";
  const news = (id, teamId, href) => ({
    id,published,headline:"  Noticia ficticia  ",categories:[{type:"team",teamId}],links:{web:{href}},
  });
  const read = async () => ({ok:true,json:async()=>({articles:[
    news(101,227,origin+"?tracking=fixture"),news(102,330,origin),news(103,227,"https://www.espn.com.mx.example.test/nota"),
  ]})});
  assert.deepEqual(await favoriteTeamEvents({tipo:"noticia",equipo:"227",ruta:"soccer/mex.1"},read,Date.parse(published)),
    [{id:"101",titulo:"Noticia ficticia",enlace:origin}]);
  assert.equal(notificationPayload({...item,tipo:"cuenta"}).b,"Tienes un aviso nuevo. Abre Nexo para verlo.");
});
