// Revisión visual con DATOS DE PRUEBA. Uso:
//   node tests/visual/capturas.mjs [carpeta-salida] [--anchos=320,390,430,768,1440] [--solo=inicio,comunidad]
// Requiere Chromium (PLAYWRIGHT_CHROMIUM_EXECUTABLE para elegir uno local). No contacta servicios externos.
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { iniciar, crearEscenario, rutaExterna, TOKEN, FIXTURE_HOST } from "./fixture-server.mjs";

const args = process.argv.slice(2);
const salida = args.find(a => !a.startsWith("--")) || "capturas";
const opt = (k, d) => (args.find(a => a.startsWith(`--${k}=`)) || "").split("=")[1] || d;
const anchos = opt("anchos", "390").split(",").map(Number);
const solo = opt("solo", "").split(",").filter(Boolean);
await mkdir(salida, { recursive: true });

const srv = await iniciar();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
const errores = [];

// Cada escena: [nombre, escenario, preparar(page)]
const tema = (t) => async (page) => page.evaluate(t => localStorage.setItem("mi-tema", JSON.stringify(t)), t);
const ESCENAS = [
  ["login", "normal", { sesion: false }],
  ["login-marcadores", "normal", { sesion: false, accion: async p => { await p.click("#partidos-publicos summary"); await p.waitForTimeout(500); } }],
  ["inicio", "normal", { hash: "inicio" }],
  ["inicio-equipo", "equipo", { hash: "inicio" }],
  ["inicio-vacio", "vacio", { hash: "inicio" }],
  ["inicio-caido", "caido", { hash: "inicio" }],
  ["inicio-editar", "normal", { hash: "inicio", accion: async p => { await p.click("#ini-editar"); await p.waitForTimeout(400); } }],
  ["deportes", "normal", { hash: "hoy" }],
  ["deportes-caido", "caido", { hash: "hoy" }],
  ["deportes-ficha", "normal", { hash: "hoy", accion: async p => { await p.locator("#hoy .juego").first().click(); await p.waitForTimeout(700); } }],
  ["comunidad", "normal", { hash: "comunidad" }],
  ["comunidad-vacia", "vacio", { hash: "comunidad" }],
  ["comunidad-larga", "largo", { hash: "comunidad", completa: true }],
  ["historia", "normal", { hash: "inicio", accion: async p => { await p.locator('#v-inicio [aria-label="Ver historias de Ana"]').click(); await p.waitForTimeout(600); } }],
  ["historia-nueva", "normal", { hash: "inicio", accion: async p => { await p.locator('#v-inicio [aria-label="Subir una historia"]').click(); await p.waitForTimeout(400); } }],
  ["perfil", "normal", { hash: "perfil" }],
  ["perfil-propio", "normal", { hash: "perfil", accion: async p => { await p.click("#perfil-abrir"); await p.waitForTimeout(700); } }],
  ["perfil-publico", "normal", { hash: "comunidad", accion: async p => { await p.locator('#feed button[aria-label="Ver perfil de Ana"]').first().click(); await p.waitForTimeout(700); } }],
  ["bitacora", "normal", { hash: "resultados" }],
  ["bitacora-guiado", "normal", { hash: "bot" }],
  ["bitacora-libre", "normal", { hash: "normal" }],
  ["mate", "normal", { hash: "mate" }],
  ["laboratorio", "normal", { hash: "laboratorio" }],
  ["melate", "normal", { hash: "melate" }],
  ["progol", "normal", { hash: "progol" }],
  ["diseno", "normal", { hash: "diseno", completa: true }],
  ["avisos", "normal", { hash: "avisos" }],
  ["bandeja", "normal", { hash: "inicio", accion: async p => { await p.click("#campana"); await p.waitForTimeout(500); } }],
  ["menu", "normal", { hash: "inicio", accion: async p => { await p.click("#abrir-menu"); await p.waitForTimeout(500); } }],
  ["equipo", "normal", { hash: "equipo" }],
  // temas
  ["tema-claro", "normal", { hash: "inicio", tema: { modo: "claro" } }],
  ["tema-oscuro", "normal", { hash: "inicio", tema: { modo: "oscuro" } }],
  ["tema-equipo", "equipo", { hash: "inicio", tema: { modo: "oscuro", preset: "equipo", fondo: { tipo: "escudo" } } }],
  ["tema-libreta", "normal", { hash: "inicio", tema: { estilo: "libreta" } }],
  ["tema-estadio", "normal", { hash: "inicio", tema: { estilo: "estadio" } }],
  ["tema-estampas", "normal", { hash: "inicio", tema: { estilo: "estampas" } }],
  ["tema-editorial", "normal", { hash: "inicio", tema: { preset: "editorial", acento: "#2156E0", modo: "claro", fondo: { tipo: "ninguno" } } }],
  ["tema-minimal", "normal", { hash: "inicio", tema: { preset: "minimal", acento: "#5B6B82", modo: "claro", fondo: { tipo: "ninguno" } } }],
  ["tema-neon", "normal", { hash: "inicio", tema: { preset: "neon", acento: "#39ff14", modo: "oscuro", fondo: { tipo: "degradado" }, fuerza: 45 } }],
  ["tema-degradado", "normal", { hash: "comunidad", tema: { modo: "oscuro", acento: "#ff7a00", fondo: { tipo: "degradado" }, fuerza: 45 } }],
  ["tema-claro-comunidad", "normal", { hash: "comunidad", tema: { modo: "claro" } }],
];

for (const ancho of anchos) {
  for (const [nombre, esc, o] of ESCENAS) {
    if (solo.length && !solo.some(s => nombre.startsWith(s))) continue;
    srv.estado.escenario = crearEscenario(esc);
    srv.estado.escenario.sesion = o.sesion !== false;
    if (o.tema) srv.estado.escenario.perfil.tema = o.tema;
    const alto = ancho >= 1024 ? 900 : ancho >= 700 ? 1024 : 844;
    const context = await browser.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1, hasTouch: ancho < 1024,
      isMobile: ancho < 700, colorScheme: o.colorScheme || "dark", reducedMotion: "reduce", locale: "es-MX", timezoneId: "America/Mexico_City" });
    await context.route("**/*", r => {
      const u = r.request().url();
      if (u.startsWith(srv.url)) return r.continue();
      if (u.startsWith(FIXTURE_HOST)) return rutaExterna(r);
      return r.abort();
    });
    const page = await context.newPage();
    page.on("pageerror", e => errores.push(`${nombre}@${ancho}: ${e.message}`));
    await page.addInitScript(([tok, sesion, t]) => {
      try {
        if (sesion) localStorage.setItem("bitacora-token", tok);
        localStorage.setItem("inst-no", "1");
        localStorage.setItem("tour-visto", "1");
        if (t) localStorage.setItem("mi-tema", JSON.stringify(t));
      } catch {}
    }, [TOKEN, o.sesion !== false, o.tema || null]);
    await page.goto(srv.url + "/#" + (o.hash || ""));
    await page.waitForTimeout(1200);
    // cerrar recordatorios ajenos a la escena (tour, momio)
    await page.evaluate(() => { document.querySelectorAll(".tour, #tour, .pregunta-momio").forEach(n => n.remove()); });
    if (o.accion) { try { await o.accion(page); } catch (e) { errores.push(`${nombre}@${ancho}: acción ${e.message.split("\n")[0]}`); } }
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 1) errores.push(`${nombre}@${ancho}: desborde horizontal de ${overflow}px`);
    await page.screenshot({ path: `${salida}/${nombre}-${ancho}.png`, fullPage: !!o.completa || ancho >= 1024 });
    await context.close();
  }
}
await browser.close();
await srv.cerrar();
console.log(errores.length ? "Observaciones:\n" + errores.join("\n") : "Sin errores de página ni desbordes.");
