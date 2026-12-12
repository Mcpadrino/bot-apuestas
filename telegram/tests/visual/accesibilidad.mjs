// Revisión de accesibilidad con DATOS DE PRUEBA (sin red). Uso:
//   node tests/visual/accesibilidad.mjs
// Comprueba en cada destino: controles sin nombre accesible, imágenes sin alt, objetivos táctiles pequeños,
// y que el foco por teclado sea visible al recorrer la cabecera y la navegación.
import { chromium } from "playwright";
import { iniciar, crearEscenario, rutaExterna, TOKEN, FIXTURE_HOST } from "./fixture-server.mjs";

const srv = await iniciar();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
const hallazgos = [];
const experiencia = process.argv.find(x => x.startsWith("--experiencia="))?.split("=")[1];
const VISTAS = ["login", "inicio", "hoy", "comunidad", "resultados", "perfil", "laboratorio", "diseno", "avisos", "configuracion", "melate", "progol"];

for (const vista of VISTAS) {
  srv.estado.escenario = crearEscenario("normal");
  srv.estado.escenario.sesion = vista !== "login";
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: "dark", reducedMotion: "reduce", locale: "es-MX" });
  await context.route("**/*", r => {
    const u = r.request().url();
    if (u.startsWith(srv.url)) return r.continue();
    if (u.startsWith(FIXTURE_HOST)) return rutaExterna(r);
    return r.abort();
  });
  const page = await context.newPage();
  await page.addInitScript(([tok, sesion, direccion]) => {
    if (sesion) localStorage.setItem("bitacora-token", tok);
    localStorage.setItem("inst-no", "1"); localStorage.setItem("tour-visto", "1");
    if (direccion) localStorage.setItem("nexo-experiencia", JSON.stringify({ v:2, experiencia:direccion, origen:"usuario", nivel:"completo" }));
  }, [TOKEN, vista !== "login", experiencia]);
  await page.goto(srv.url + "/#" + (vista === "login" ? "" : vista));
  await page.waitForTimeout(1300);
  const r = await page.evaluate(() => {
    const visible = e => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && !e.closest("[hidden],[aria-hidden='true']"); };
    // controles ocultos visualmente que solo aparecen con foco (p. ej. #refrescar en pantallas táctiles): no son objetivos táctiles
    const soloFoco = e => { const s = getComputedStyle(e); return s.opacity === "0" && s.clipPath.startsWith("inset(50%"); };
    const nombre = e => (e.getAttribute("aria-label") || e.getAttribute("title") || e.textContent || "").trim()
      || (e.querySelector("img[alt]")?.alt || "").trim() || (e.labels && [...e.labels].map(l => l.textContent).join("").trim()) || "";
    const out = { sinNombre: [], sinAlt: [], pequenos: [], contraste: [] };
    const raiz = getComputedStyle(document.documentElement);
    const contexto = Object.assign(document.createElement("canvas"), { width:1, height:1 }).getContext("2d");
    function luminancia(color) {
      contexto.clearRect(0,0,1,1);
      contexto.fillStyle = color;
      contexto.fillRect(0,0,1,1);
      const canales = [...contexto.getImageData(0,0,1,1).data].slice(0,3).map(x => {
        const c = x / 255;
        return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
      });
      return canales[0] * .2126 + canales[1] * .7152 + canales[2] * .0722;
    }
    for (const [fondo,texto] of [["--bg","--fg"],["--surface","--muted"]]) {
      const a = luminancia(raiz.getPropertyValue(fondo).trim()), b = luminancia(raiz.getPropertyValue(texto).trim());
      const ratio = (Math.max(a,b) + .05) / (Math.min(a,b) + .05);
      if (ratio < 4.5) out.contraste.push(`${texto} sobre ${fondo} ${ratio.toFixed(2)}:1`);
    }
    document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea, [role=tab]").forEach(e => {
      if (!visible(e)) return;
      const id = e.id ? "#" + e.id : e.tagName.toLowerCase() + "." + [...e.classList].join(".");
      if (!nombre(e) && !(e.tagName === "INPUT" && (e.placeholder || e.closest("label")))) out.sinNombre.push(id);
      const b = e.getBoundingClientRect();
      if (e.matches("button, a[href], [role=tab]") && !e.closest("p, li, small") && !soloFoco(e) && (b.height < 32 || b.width < 32)) out.pequenos.push(`${id} ${Math.round(b.width)}×${Math.round(b.height)}`);
    });
    document.querySelectorAll("img").forEach(i => { if (visible(i) && !i.hasAttribute("alt")) out.sinAlt.push(i.src.slice(0, 60)); });
    return out;
  });
  for (const [k, l] of Object.entries(r)) if (l.length) hallazgos.push(`${vista}: ${k} → ${[...new Set(l)].slice(0, 8).join(", ")}${l.length > 8 ? " …" : ""}`);
  // Teclado: el foco debe dejar una marca visible (outline o box-shadow) en los primeros controles
  if (vista === "inicio") {
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      const f = await page.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e);
        return { id: e.id || e.textContent.trim().slice(0, 20), marca: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" }; });
      if (!f.marca) hallazgos.push(`teclado: foco sin marca visible en ${f.id}`);
    }
    // Actualizar: oculto al tacto, pero con teclado debe aparecer completo al recibir foco
    await page.focus("#refrescar");
    const ref = await page.evaluate(() => { const b = document.getElementById("refrescar").getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
    if (ref[0] < 40 || ref[1] < 40) hallazgos.push(`teclado: #refrescar no aparece al recibir foco (${ref.join("×")})`);
  }
  await context.close();
}
await browser.close();
await srv.cerrar();
console.log(hallazgos.length ? "Hallazgos:\n" + hallazgos.join("\n") : "Sin hallazgos de accesibilidad.");
if (hallazgos.length && process.argv.includes("--estricto")) process.exitCode = 1;
