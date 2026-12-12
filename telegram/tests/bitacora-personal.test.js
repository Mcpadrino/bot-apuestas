import assert from "node:assert/strict";
import { test } from "node:test";
import { bitacoraCsv } from "../app/bitacora-personal.js";

test("exporta CSV con estados y mantiene los conceptos como texto", () => {
  const result = bitacoraCsv([{ fecha:"2026-12-12", tipo:"apuesta", concepto:' =1+"prueba"', resultado:"nula",
    monto:20, cuota:1.6, archivado:true }]);
  assert.match(result, /"Monto MXN"/);
  assert.match(result, /"' =1\+""prueba""","20","1.6","Nula","Sí"/);
});
