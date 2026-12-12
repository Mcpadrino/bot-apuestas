import test from "node:test";
import assert from "node:assert/strict";
import { resolveRoute, mainRoute } from "../app/navigation.js";

test("la terminología nueva y los marcadores antiguos llegan a los mismos destinos", () => {
  const pairs = [
    ["marcadores", "hoy", "hoy"], ["deportes", "hoy", "hoy"],
    ["historial", "resultados", "resultados"], ["bitacora", "resultados", "resultados"],
    ["mis-apuestas", "normal", "resultados"], ["personalizacion", "diseno", "perfil"],
    ["notificaciones", "avisos", "perfil"],
  ];
  const sections = Object.fromEntries([...pairs.map(([, view]) => view), "admin", "laboratorio", "melate", "progol"].map(key => [key, true]));
  for (const [label, view, destination] of pairs) {
    assert.equal(resolveRoute(label, sections, false), view);
    assert.equal(resolveRoute(view, sections, false), view);
    assert.equal(mainRoute(view), destination);
  }
  for (const laboratory of ["laboratorio", "melate", "progol"]) assert.equal(resolveRoute(laboratory, sections, false), laboratory);
  assert.equal(resolveRoute("admin", sections, false), "inicio");
  assert.equal(resolveRoute("recurso-desconocido", sections, false), "inicio");
});
