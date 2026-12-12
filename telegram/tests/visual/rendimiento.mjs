// Medición de rendimiento EMULADA con DATOS DE PRUEBA (Chromium sin interfaz, sin red externa). Uso:
//   node tests/visual/rendimiento.mjs [--etiqueta=despues] [--json=salida.json]
// Mide, sobre la app servida por el servidor de fixtures:
//   · peso de HTML/CSS/JS transferido en la primera carga (sin caché, sin service worker),
//   · FCP, LCP y fin de carga con red normal y con red lenta emulada (Fast 3G aproximado),
//   · fluidez del desplazamiento de Inicio con CPU 4× más lenta (duración de cuadros con requestAnimationFrame),
//   · número de capas con backdrop-filter visibles (coste de la translucidez),
//   · y lo mismo con efectos «Ligero» (sin cristal ni luz) cuando la app lo admite.
// IMPORTANTE: son mediciones en un navegador emulado en un servidor; NO equivalen a un dispositivo real
// (no se afirma ningún valor de FPS en el Samsung Galaxy S25+).
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { iniciar, crearEscenario, rutaExterna, TOKEN, FIXTURE_HOST } from "./fixture-server.mjs";

const args = process.argv.slice(2);
const opt = (k, d) => (args.find(a => a.startsWith(`--${k}=`)) || "").split("=")[1] || d;
const etiqueta = opt("etiqueta", "medicion"), salidaJson = opt("json", "");
const direccion = opt("experiencia", "liquid");
const REPETICIONES = Number(opt("repeticiones", "3"));

const srv = await iniciar();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
const mediana = xs => { const o = [...xs].sort((a, b) => a - b); return o.length ? o[Math.floor(o.length / 2)] : null; };

async function medir({ lenta = false, cpu = 1, experiencia = null }) {
  srv.estado.escenario = crearEscenario("equipo");
  srv.estado.escenario.sesion = true;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    colorScheme: "dark", locale: "es-MX", serviceWorkers: "block" });
  await context.route("**/*", r => {
    const u = r.request().url();
    if (u.startsWith(srv.url)) return r.continue();
    if (u.startsWith(FIXTURE_HOST)) return rutaExterna(r);
    return r.abort();
  });
  const page = await context.newPage();
  await page.addInitScript(([tok, exp]) => {
    localStorage.setItem("bitacora-token", tok); localStorage.setItem("inst-no", "1"); localStorage.setItem("tour-visto", "1");
    localStorage.setItem("nexo-experiencia", JSON.stringify(exp || { experiencia: "liquid", origen: "usuario", nivel: "completo" }));
    window.__lcp = 0;
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
  }, [TOKEN, experiencia || { v:2, experiencia:direccion, origen:"usuario", nivel:"completo" }]);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (lenta) await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  const bytes = { css: 0, js: 0, html: 0, otros: 0 };
  const tipos = new Map();
  cdp.on("Network.responseReceived", e => tipos.set(e.requestId, e.type));
  cdp.on("Network.loadingFinished", e => {
    const t = tipos.get(e.requestId), k = t === "Stylesheet" ? "css" : t === "Script" ? "js" : t === "Document" ? "html" : "otros";
    bytes[k] += e.encodedDataLength;
  });
  const t0 = Date.now();
  await page.goto(srv.url + "/#inicio", { waitUntil: "load", timeout: 90000 });
  const carga = Date.now() - t0;
  await page.waitForSelector("#v-inicio:not([hidden])", { timeout: 60000 });
  await page.waitForTimeout(1500);
  const pintura = await page.evaluate(() => ({
    fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
    lcp: window.__lcp || null,
    capasCristal: [...document.querySelectorAll("*")].filter(n => {
      const c = getComputedStyle(n), r = n.getBoundingClientRect();
      return (c.backdropFilter && c.backdropFilter !== "none") && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && c.visibility !== "hidden";
    }).length,
    nodos: document.getElementsByTagName("*").length,
  }));
  // coste del hilo principal durante el desplazamiento (CDP Performance.getMetrics: estilo, maquetación, script, tareas)
  await cdp.send("Performance.enable");
  const met = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
  const m0 = await met();
  // desplazamiento: 90 cuadros bajando la página; duración de cada cuadro con rAF
  const scroll = await page.evaluate(async () => {
    const tiempos = []; let ultimo = performance.now();
    const alto = document.documentElement.scrollHeight - innerHeight;
    await new Promise(fin => {
      let i = 0;
      const paso = ahora => { tiempos.push(ahora - ultimo); ultimo = ahora; scrollTo(0, (alto * i) / 90); if (++i <= 90) requestAnimationFrame(paso); else fin(); };
      requestAnimationFrame(paso);
    });
    tiempos.shift();
    const o = [...tiempos].sort((a, b) => a - b);
    return { mediana: o[Math.floor(o.length / 2)], p95: o[Math.floor(o.length * .95)], largos: tiempos.filter(t => t > 34).length, cuadros: tiempos.length };
  });
  const m1 = await met();
  const ms = k => +(((m1[k] || 0) - (m0[k] || 0)) * 1000).toFixed(1);
  scroll.hilo = { estilo: ms("RecalcStyleDuration"), maquetacion: ms("LayoutDuration"), script: ms("ScriptDuration"), tareas: ms("TaskDuration") };
  async function cuanto(selector, espera) {
    const inicio = Date.now();
    await page.evaluate(css => document.querySelector(css).click(), selector);
    await page.waitForSelector(espera, { state:"visible" });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return Date.now() - inicio;
  }
  const menu = await cuanto("#abrir-menu", "#menu:not([aria-hidden='true'])");
  await page.evaluate(() => document.querySelector("#cerrar-menu").click());
  const navegacion = await cuanto('[data-v2="perfil"]', "#v-perfil:not([hidden])");
  await cuanto("#pf-config-abrir", "#v-configuracion:not([hidden])");
  await cuanto('#v-configuracion a[href="#diseno"]', "#ds-direcciones");
  const siguiente = direccion === "nexo-editorial" ? "obsidian" : "nexo-editorial";
  const cambio = await cuanto(`#ds-direcciones [data-direccion="${siguiente}"]`,
    `html[data-experiencia="${siguiente}"] #ds-direcciones`);
  await context.close();
  return { carga, ...pintura, bytes, scroll, menu, navegacion, cambio };
}

const casos = [
  ["red normal · CPU 1×", { }],
  ["red lenta emulada · CPU 4×", { lenta: true, cpu: 4 }],
  ["desplazamiento · CPU 4×", { cpu: 4 }],
  ["efectos Ligero · CPU 4×", { cpu: 4, experiencia: { experiencia: direccion, origen: "usuario", nivel: "ligero", fx: { transparencia: false, desenfoque: false, animaciones: false, iluminacion: false } } }],
];
const resultados = {};
for (const [nombre, o] of casos) {
  const corridas = [];
  for (let i = 0; i < REPETICIONES; i++) corridas.push(await medir(o));
  resultados[nombre] = {
    carga_ms: mediana(corridas.map(c => c.carga)), fcp_ms: mediana(corridas.map(c => c.fcp)), lcp_ms: mediana(corridas.map(c => c.lcp)),
    css_kb: +(corridas[0].bytes.css / 1024).toFixed(1), js_kb: +(corridas[0].bytes.js / 1024).toFixed(1), html_kb: +(corridas[0].bytes.html / 1024).toFixed(1),
    capas_cristal: corridas[0].capasCristal, nodos: corridas[0].nodos,
    cuadro_mediana_ms: +mediana(corridas.map(c => c.scroll.mediana)).toFixed(1), cuadro_p95_ms: +mediana(corridas.map(c => c.scroll.p95)).toFixed(1),
    cuadros_largos: mediana(corridas.map(c => c.scroll.largos)), cuadros: corridas[0].scroll.cuadros,
    scroll_estilo_ms: mediana(corridas.map(c => c.scroll.hilo.estilo)), scroll_maquetacion_ms: mediana(corridas.map(c => c.scroll.hilo.maquetacion)),
    scroll_script_ms: mediana(corridas.map(c => c.scroll.hilo.script)), scroll_tareas_ms: mediana(corridas.map(c => c.scroll.hilo.tareas)),
    menu_ms: mediana(corridas.map(c => c.menu)), navegacion_ms: mediana(corridas.map(c => c.navegacion)), cambio_experiencia_ms: mediana(corridas.map(c => c.cambio)),
  };
  console.log(etiqueta, "·", nombre, JSON.stringify(resultados[nombre]));
}
if (salidaJson) await writeFile(salidaJson, JSON.stringify({ etiqueta, fecha: new Date().toISOString(), emulado: true, resultados }, null, 2));
await browser.close();
await srv.cerrar?.();
process.exit(0);
