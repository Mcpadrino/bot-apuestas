import assert from "node:assert/strict";
import { test } from "node:test";
import { deliverPush, notificationPayload } from "../lib/push-nexo.js";

const id = "708b8da9-0537-4539-a72d-5e8bdb303be3";
const item = { tipo:"comentario", aviso:id, llave:"social:"+id, texto:"Contenido privado", monto:"$850",
  endpoint:"https://fcm.googleapis.com/fcm/send/fixture", p256dh:Buffer.concat([Buffer.from([4]),Buffer.alloc(64)]).toString("base64url"),
  auth:Buffer.alloc(16).toString("base64url") };

test("Push transmite aviso genérico y abre el destino autorizado sin incluir valores privados", async () => {
  assert.equal(notificationPayload(item).u,"/?push="+id+"#inicio");
  assert.equal(notificationPayload({...item,tipo:"movimiento"}),null);
  assert.equal(await deliverPush(item,async (_sub,body,options) => {
    assert.equal(body.includes("Contenido privado"),false);
    assert.equal(body.includes("$850"),false);
    assert.match(options.topic,/^[A-Za-z0-9_-]{32}$/);
  }),"enviado");
});

test("Push descarta destinos desconocidos, revoca expirados y reintenta fallos transitorios", async () => {
  const noSend = async () => assert.fail("Se llamó al proveedor.");
  const fail = statusCode => async () => { throw { statusCode }; };
  assert.equal(await deliverPush({...item,endpoint:"https://example.test/send"},noSend),"descartar");
  assert.equal(await deliverPush(item,fail(410)),"expirado");
  assert.equal(await deliverPush(item,fail(429)),"reintentar");
  assert.equal(await deliverPush(item,fail(400)),"descartar");
});
