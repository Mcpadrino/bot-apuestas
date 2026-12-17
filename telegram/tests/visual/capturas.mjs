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
// --formato=jpg reduce el peso para guardar capturas en docs/; --direccion=obsidian|editorial|atmosphere aplica una
// propuesta de la galería creativa (tests/visual/galeria/direcciones.css), que no forma parte de la app.
const formato = opt("formato", "png");
const direccion = opt("direccion", "");
const experiencia = opt("experiencia", "");
const comprobar = args.includes("--comprobar");
const sufijo = opt("sufijo", "");
if (!comprobar) await mkdir(salida, { recursive: true });

const srv = await iniciar();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
const errores = [];

// Cada escena: [nombre, escenario, preparar(page)]
const tema = (t) => async (page) => page.evaluate(t => localStorage.setItem("mi-tema", JSON.stringify(t)), t);
// Funciones sociales de Codex (apagadas en el Preview): se simulan en el navegador con datos de prueba
// claramente identificados, igual que tests/nexo.test.js. El resto de /api/web sigue en el servidor de fixtures.
const PERMISOS_SOCIALES = ["social_perfil", "social_seguir", "social_solicitudes", "social_guardar", "social_bloquear", "social_reportar"];
const PROPIO = { id: "f1x70000-0000-4000-b000-000000000001", alias: "luis_prueba", nombre: "Luis", privado: true, puede_ver: true,
  seguidores: 12, seguidos: 9, bio: "Perfil de prueba: futbol, básquet y datos." };
const OTRO = { id: "f1x70000-0000-4000-b000-000000000002", alias: "ana_prueba", nombre: "Ana", privado: false, puede_ver: true, seguidores: 30, seguidos: 4 };
const POSTS = [
  { id: "f1x70000-0000-4000-b000-000000000010", autor: "Ana", autor_id: OTRO.id, texto: "Publicación de prueba: el mediocampo de Halcones gana casi todos los duelos.",
    visibilidad: "comunidad", creada: new Date(Date.now() - 36e5).toISOString(), version: 1 },
  { id: "f1x70000-0000-4000-b000-000000000011", autor: "Luis", autor_id: PROPIO.id, mio: true, texto: "Publicación de prueba propia: guardo esta lectura para el domingo.",
    visibilidad: "seguidores", creada: new Date(Date.now() - 72e5).toISOString(), version: 1 },
];
const social = async page => page.route("**/api/web", async route => {
  const { op, datos = {} } = route.request().postDataJSON() || {};
  const json = j => route.fulfill({ json: j });
  if (op === "perfil") { const r = await route.fetch(); return json({ ...(await r.json()), publicaciones_permanentes: true, social: true }); }
  if (op === "social_perfil_leer") return json({ mio: !datos.id, perfil: datos.id ? OTRO : PROPIO, permisos: PERMISOS_SOCIALES });
  if (op === "social_personas") return json({ lista: datos.modo === "seguidores" ? [OTRO] : [], siguiente: null });
  if (op === "publicaciones_nexo") return json({ lista: POSTS, permisos: PERMISOS_SOCIALES, siguiente: null, comentarios: true });
  if (op === "comentarios_nexo") return json({ lista: [], siguiente: null });
  return route.continue();
});

const PROPIA = { experiencia: "propia", origen: "usuario", nivel: "completo" };
const ESCENAS = [
  ["login", "normal", { sesion: false }],
  ["login-teclado", "normal", { sesion: false, accion: async p => { await p.click("#l-user"); await p.waitForTimeout(450); } }],
  ["login-marcadores", "normal", { sesion: false, accion: async p => { await p.click("#partidos-publicos summary"); await p.waitForTimeout(500); } }],
  ["inicio", "normal", { hash: "inicio" }],
  ["inicio-equipo", "equipo", { hash: "inicio", completa: true }],
  ["inicio-vacio", "vacio", { hash: "inicio" }],
  ["inicio-caido", "caido", { hash: "inicio" }],
  ["inicio-editar", "normal", { hash: "inicio", accion: async p => { await p.click("#ini-editar"); await p.waitForTimeout(400); } }],
  ["deportes", "normal", { hash: "hoy" }],
  ["deportes-caido", "caido", { hash: "hoy" }],
  ["deportes-ficha", "normal", { hash: "hoy", accion: async p => { await p.locator("#hoy .juego").first().click(); await p.waitForTimeout(700); } }],
  ["comunidad", "normal", { hash: "comunidad" }],
  ["comunidad-compositor", "largo", { hash: "comunidad", accion: async p => { await p.evaluate(() => scrollTo(0, 900)); await p.waitForTimeout(400); await p.click("#pub-flotante"); await p.waitForTimeout(500); } }],
  ["comunidad-escribiendo", "normal", { hash: "comunidad", accion: async p => { await p.click("#p-texto"); await p.keyboard.type("Lectura de prueba"); await p.waitForTimeout(300); } }],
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
  ["menu-busqueda", "normal", { hash: "inicio", accion: async p => { await p.click("#buscar-abrir"); await p.waitForTimeout(500); await p.keyboard.type("prueba"); await p.waitForTimeout(200); } }],
  ["inicio-desplazado", "normal", { hash: "inicio", accion: async p => { await p.evaluate(() => scrollTo(0, 520)); await p.waitForTimeout(400); } }],
  ["deportes-desplazado", "normal", { hash: "hoy", accion: async p => { await p.evaluate(() => scrollTo(0, 300)); await p.waitForTimeout(400); } }],
  ["equipo", "normal", { hash: "equipo" }],
  // temas
  ["tema-claro", "normal", { hash: "inicio", tema: { modo: "claro" } }],
  ["tema-oscuro", "normal", { hash: "inicio", tema: { modo: "oscuro" } }],
  ["tema-equipo", "equipo", { hash: "inicio", tema: { modo: "oscuro", preset: "equipo", fondo: { tipo: "escudo" } }, experiencia: PROPIA }],
  ["tema-libreta", "normal", { hash: "inicio", tema: { estilo: "libreta" }, experiencia: PROPIA }],
  ["tema-estadio", "normal", { hash: "inicio", tema: { estilo: "estadio" }, experiencia: PROPIA }],
  ["tema-estampas", "normal", { hash: "inicio", tema: { estilo: "estampas" }, experiencia: PROPIA }],
  ["tema-editorial", "normal", { hash: "inicio", tema: { preset: "editorial", acento: "#2156E0", modo: "claro", fondo: { tipo: "ninguno" } }, experiencia: PROPIA }],
  ["tema-minimal", "normal", { hash: "inicio", tema: { preset: "minimal", acento: "#5B6B82", modo: "claro", fondo: { tipo: "ninguno" } }, experiencia: PROPIA }],
  ["tema-neon", "normal", { hash: "inicio", tema: { preset: "neon", acento: "#39ff14", modo: "oscuro", fondo: { tipo: "degradado" }, fuerza: 45 }, experiencia: PROPIA }],
  ["tema-degradado", "normal", { hash: "comunidad", tema: { modo: "oscuro", acento: "#ff7a00", fondo: { tipo: "degradado" }, fuerza: 45 }, experiencia: PROPIA }],
  // efectos y luz del equipo (preferencias locales de app/experiencia.js)
  ["fx-ligero", "equipo", { hash: "inicio", experiencia: { experiencia: "liquid", origen: "usuario", nivel: "ligero", fx: { transparencia: false, desenfoque: false, animaciones: false, iluminacion: false } } }],
  ["fx-sin-desenfoque", "equipo", { hash: "inicio", accion: async p => { await p.evaluate(() => scrollTo(0, 520)); await p.waitForTimeout(400); },
    experiencia: { experiencia: "liquid", origen: "usuario", nivel: "medida", fx: { transparencia: true, desenfoque: false, animaciones: true, iluminacion: true } } }],
  ["amb-off", "equipo", { hash: "inicio", experiencia: { experiencia: "liquid", origen: "usuario", nivel: "completo", ambiente: "off" } }],
  ["amb-inmersiva", "equipo", { hash: "inicio", experiencia: { experiencia: "liquid", origen: "usuario", nivel: "completo", ambiente: "inmersiva" } }],
  ["amb-inmersiva-claro", "equipo", { hash: "inicio", tema: { modo: "claro" }, experiencia: { experiencia: "liquid", origen: "usuario", nivel: "completo", ambiente: "inmersiva" } }],
  ["tema-claro-comunidad", "normal", { hash: "comunidad", tema: { modo: "claro" } }],
  // Comparación (antes · propuestas · después): mismos datos, tamaño y estado. Equipo favorito de prueba «Halcones».
  ["beta-push", "normal", { hash:"avisos", antes:page=>page.route("**/api/web",async route=>{
    const {op}=route.request().postDataJSON();
    if (op==="nexo_config") return route.fulfill({json:{correo:true,disponible:true,solo_consulta:true,push_nexo:true}});
    if (op==="push_nexo") return route.fulfill({json:{tipos:["comentario"],zona:"America/Mexico_City",dispositivos:[],eventos:true,envio:true}});
    return route.continue();
  }), accion:page=>page.locator("#np-preferencias").waitFor(), completa:true }],
  ["cmp-inicio", "equipo", { hash: "inicio", completa: true }],
  ["cmp-perfil", "equipo", { hash: "perfil", antes: social, completa: true }],
  ["cmp-comunidad", "normal", { hash: "comunidad", antes: social }],
  ["cmp-menu", "equipo", { hash: "inicio", accion: async p => { await p.click("#abrir-menu"); await p.waitForTimeout(500); } }],
  ["cmp-deportes", "normal", { hash: "hoy" }],
  ["cmp-personalizacion", "equipo", { hash: "diseno" }],
  ["cmp-claro", "equipo", { hash: "inicio", tema: { modo: "claro" } }],
  ["social-perfil", "equipo", { hash: "perfil", antes: social, completa: true }],
  ["social-comunidad", "normal", { hash: "comunidad", antes: social, completa: true }],
  ["configuracion", "equipo", { hash: "configuracion", antes: social }],
  ["social-ajeno", "normal", { hash: "comunidad", antes: social, completa: true, accion: async p => {
    await p.locator("#nx-posts-lista article").first().getByRole("button", { name: "Ana" }).first().click(); await p.waitForTimeout(800); } }],
  ["social-claro", "equipo", { hash: "perfil", antes: social, tema: { modo: "claro" } }],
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
    if (o.antes) await o.antes(page);
    if (direccion) await page.addInitScript(d => {
      const marcar = () => { if (document.documentElement) document.documentElement.dataset.direccion = d; };
      marcar();
      document.addEventListener("DOMContentLoaded", () => {
        marcar();
        const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/tests/visual/galeria/direcciones.css"; document.head.append(l);
      });
    }, direccion);
    page.on("pageerror", e => errores.push(`${nombre}@${ancho}: ${e.message}`));
    await page.addInitScript(([tok, sesion, t, exp]) => {
      try {
        if (sesion) localStorage.setItem("bitacora-token", tok);
        localStorage.setItem("inst-no", "1");
        localStorage.setItem("tour-visto", "1");
        if (t) localStorage.setItem("mi-tema", JSON.stringify(t));
        if (exp) localStorage.setItem("nexo-experiencia", JSON.stringify(exp));
      } catch {}
    }, [TOKEN, o.sesion !== false, o.tema || null, o.experiencia === undefined
      ? { v:2, experiencia: experiencia || "liquid", origen: "usuario", nivel: "completo" } : o.experiencia]);
    await page.goto(srv.url + "/#" + (o.hash || ""));
    await page.waitForTimeout(1200);
    // cerrar recordatorios ajenos a la escena (tour, momio)
    await page.evaluate(() => { document.querySelectorAll(".tour, #tour, .pregunta-momio").forEach(n => n.remove()); });
    if (o.accion) { try { await o.accion(page); } catch (e) { errores.push(`${nombre}@${ancho}: acción ${e.message.split("\n")[0]}`); } }
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 1) errores.push(`${nombre}@${ancho}: desborde horizontal de ${overflow}px`);
    if (nombre==="beta-push" && await page.evaluate(()=>{
      const rect=id=>document.getElementById(id).getBoundingClientRect();
      return rect("np-preferencias").top < Math.max(rect("np-actualizar").bottom,rect("np-diagnostico").bottom);
    })) errores.push(`beta-push@${ancho}: las preferencias cubren los controles del dispositivo`);
    if (experiencia && await page.locator("html").getAttribute("data-experiencia") !== experiencia) {
      errores.push(`${nombre}@${ancho}: la experiencia activa no coincide`);
    }
    if (!comprobar) await page.screenshot({ path: `${salida}/${nombre}${sufijo}-${ancho}.${formato === "jpg" ? "jpg" : "png"}`,
      fullPage: !!o.completa || ancho >= 1024, ...(formato === "jpg" ? { type: "jpeg", quality: 78 } : {}) });
    await context.close();
  }
}
await browser.close();
await srv.cerrar();
console.log(errores.length ? "Observaciones:\n" + errores.join("\n") : "Sin errores de página ni desbordes.");
if (errores.length && args.includes("--estricto")) process.exitCode = 1;
