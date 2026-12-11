import assert from "node:assert/strict";
import { test } from "node:test";
import tarjeta from "../api/tarjeta.js";

test("la tarjeta de resultados conserva el contrato PNG", async () => {
  const image = Buffer.from(JSON.stringify({
    k: "resultado", r: "gana", m: "2 – 1",
    l: { n: "Local de prueba" }, v: { n: "Visita de prueba" },
  })).toString("base64url");
  const result = { headers: {} };
  const response = {
    setHeader(name, value) { result.headers[name] = value; },
    status(code) { result.status = code; return this; },
    send(body) { result.body = body; },
    end() {},
  };
  await tarjeta({ query: { d: image } }, response);
  assert.equal(result.status, 200);
  assert.equal(result.headers["content-type"], "image/png");
  assert.equal(result.body.subarray(1, 4).toString(), "PNG");
  assert.equal(result.body.readUInt32BE(16), 1024);
  assert.equal(result.body.readUInt32BE(20), 512);
});
