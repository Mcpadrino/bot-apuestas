import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, access } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { chromium, devices } from "playwright";
import web from "../api/web.js";
import img from "../api/img.js";
import automation from "../api/automatizacion.js";
import { accessibleAccent, contrast } from "../app/theme.js";
import { normalizar as normalizarExperiencia } from "../app/experiencia.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const TOKEN = "a".repeat(64);
const OTHER = "b".repeat(64);
const FIXTURE_IMAGE = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG1sAAAAASUVORK5CYII=";
const fixturePhoto = "data:image/png;base64," + FIXTURE_IMAGE;
const posts = [
  { id: 11, autor: "Ana", uid: "ana", texto: "Análisis de la jornada", foto: true, creada: new Date().toISOString(),
    expira: new Date(Date.now() + 86400000).toISOString(), apuesta: { seleccion: "Ejemplo", cuota: 2, monto: null, cobro: 45 } },
  { id: 12, autor: "Ana", uid: "ana", texto: "Historia deportiva", foto: true, historia: true, creada: new Date().toISOString() },
];
const bets = [];
const seen = [];
const sessions = new Map([[OTHER, "otro"]]);
const profiles = { ana: { nombre: "Ana" }, luis: { nombre: "Luis" } };
let browser;
let server;
let workerVersionOffset = 0;
let url;
const originalFetch = globalThis.fetch;

function fixtureRpc(fn, action, d) {
  seen.push([fn, action, d]);
  if (fn === "web") {
    if (action === "login") {
      if (d.pass !== "prueba123") return { error: "Credenciales incorrectas." };
      sessions.set(TOKEN, "nexo");
      return { token: TOKEN };
    }
    if (action === "sesion") return sessions.get(d.token) || null;
    if (action === "salir") return sessions.delete(d.token);
    if (action === "todas") return { nombre: "Luis", banca: 200, apuestas: bets.filter(b => b.usuario === d.usuario) };
  }
  if (fn === "admin") {
    if (action === "registro") return d.codigo === "INVITA1" ? { ok: true } : { error: "Invitación inválida." };
    if (action === "avisos_get") return { momio: "decimal" };
  }
  if (fn === "terminos") return { v: "2026-11-10" };
  if (fn === "comunidad") {
    if (action === "feed") return posts;
    if (action === "publicar") {
      const id = 100 + posts.length;
      posts.push({ id, autor: "Luis", uid: "luis", mio: true, historia: d.historia, texto: d.texto,
        creada: new Date().toISOString(), expira: new Date(Date.now() + 86400000).toISOString() });
      return { id, autor: "Luis" };
    }
    if (action === "imagen") return [11, 12].includes(d.id) ? fixturePhoto : null;
  }
  if (fn === "perfiles") {
    if (action === "avatares") return { ...profiles, luis: { ...profiles.luis, yo: true } };
    if (action === "ver") return { uid: d.uid, mio: d.uid === "luis", nombre: profiles[d.uid].nombre,
      desde: "2026-01-01", perfil: { bio: "Me gusta el deporte." }, stats: { neto: d.uid === "luis" ? -15 : null }, muro: [] };
  }
  if (fn === "bot") {
    if (action === "registrar") {
      const bet = { ...d, id: 101, creada: new Date().toISOString(), resultado: "pendiente", logo: "" };
      bets.push(bet);
      return bet;
    }
    if (action === "cerrar") {
      const bet = bets.find(item => item.id === d.id && item.usuario === d.usuario);
      if (!bet) return null;
      bet.resultado = d.resultado;
      return bet;
    }
  }
  if (fn === "mas" && action === "perfil") return { nombre: "Luis", tema: {} };
  if (fn === "mas" && action === "movimientos") return { lista: [] };
  if (fn === "notif") {
    if (action === "bandeja_n") return 1;
    if (action === "bandeja") return { no_leidas: 1, lista: [] };
    if (action === "gente" || action === "mis" || action === "resumen_quienes") return [];
  }
  return {};
}

function boundary(res) {
  return {
    setHeader: (...args) => res.setHeader(...args),
    status(code) { res.statusCode = code; return this; },
    json(data) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); },
    send(data) { res.end(data); },
    end() { res.end(); },
  };
}

const game = { id: "874", ruta: "soccer/mex.1", liga: "Liga MX", estado: "in", inicio: new Date().toISOString(),
  detalle: "45′", visita: { nombre: "Visita", marcador: 1 }, local: { nombre: "Local", marcador: 0 } };
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };

before(async () => {
  Object.assign(process.env, { SUPABASE_URL: "https://rpc.test", SUPABASE_KEY: "fixture", BOT_CLAVE: "fixture", TELEGRAM_TOKEN: "" });
  delete process.env.VERCEL;
  globalThis.fetch = async (input, options) => {
    const target = new URL(input);
    if (target.hostname === "rpc.test") {
      const { p_accion, p_datos } = JSON.parse(options.body);
      return Response.json(fixtureRpc(target.pathname.split("/").at(-1), p_accion, p_datos));
    }
    if (target.hostname.endsWith(".espn.com")) return Response.json({ sports: [], leagues: [] });
    if (target.hostname === "127.0.0.1") return originalFetch(input, options);
    throw new Error("La prueba intentó acceder a un servicio externo: " + target.hostname);
  };
  server = createServer(async (req, res) => {
    try {
      const location = new URL(req.url, "http://localhost");
      const handler = { "/api/web": web, "/api/img": img, "/api/automatizacion": automation }[location.pathname];
      const output = boundary(res);
      if (handler) {
        let body = "";
        for await (const chunk of req) body += chunk;
        req.body = body ? (() => { try { return JSON.parse(body); } catch { return body; } })() : undefined;
        req.query = Object.fromEntries(location.searchParams);
        await handler(req, output);
        return;
      }
      if (location.pathname === "/api/hoy") {
        return output.json({ partidos: [game] });
      }
      if (location.pathname === "/api/noticias") return output.json({ noticias: [{ titulo: "Noticias de prueba", link: "https://example.test/noticia" }] });
      if (location.pathname === "/api/deportes") return output.json({ partido: game, estadisticas: [] });
      if (location.pathname === "/api/melate") {
        if (location.searchParams.get("op") === "progol") return output.json([{
          juego: "progol", concurso: 901, datos: { partidos: [
            { n: 1, local: "Equipo Norte", visita: "Equipo Sur", p: { L: 0.5, E: 0.2, V: 0.3 } },
          ] }, resultados: { partidos: ["L"] },
        }]);
        if (location.searchParams.get("op") === "ver") return output.json({ sorteos: [] });
        return output.json({ juego: "melate", nombre: "Melate", n: 56, sorteos: [
          [4000, "2026-11-01", 2, 8, 15, 22, 43, 51, 52],
          [4001, "2026-11-04", 3, 9, 16, 23, 44, 53, 54],
        ] });
      }
      const file = resolve(root, "." + (location.pathname === "/" ? "/index.html" : location.pathname));
      if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) return output.status(404).end();
      let data = await readFile(file);
      if (location.pathname === "/sw.js" && workerVersionOffset) {
        data = data.toString().replace('const navigacion =', 'self.reached = [e.request.mode, url.pathname, location.origin]; const navigacion =').replace('const key = navigacion', 'self.reached.push(navegacion, typeof caches); const key = navigacion').replace(/nexo-shell-(\d+)/, (_, value) => "nexo-shell-" + (Number(value) + workerVersionOffset));
      }
      res.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
      res.end(data);
    } catch (error) {
      res.statusCode = error.code === "ENOENT" ? 404 : 500;
      res.end();
    }
  });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  url = "http://127.0.0.1:" + server.address().port;
  const localChrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
    await access(localChrome).then(() => localChrome, () => undefined);
  browser = await chromium.launch({ executablePath });
});

after(async () => {
  globalThis.fetch = originalFetch;
  await browser?.close();
  await new Promise(done => server?.close(done) ?? done());
});

test("flujo móvil: acceso, portada, publicación, historia, perfil, registro y Laboratorio", { timeout: 45000 }, async () => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  await context.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const imageRequests = [];
  page.on("request", request => { if (request.url().includes("/api/img?")) imageRequests.push(request); });
  const click = selector => page.locator(selector).click({ timeout: 5000 });
  const visible = selector => page.locator(selector).waitFor({ state: "visible", timeout: 6000 });
  await page.goto(url);
  await visible("#v-login");
  await click("#partidos-publicos summary");
  await visible('#marcadores-publicos p:text("Visita – Local")');
  await page.fill("#l-user", "luis");
  await page.fill("#l-pass", "incorrecta");
  await click("#l-btn");
  await visible('#status:text("Credenciales incorrectas.")');
  await page.fill("#l-pass", "prueba123");
  await click("#l-btn");
  await visible("#inicio .nexo-match");
  await visible('#inicio a:text("Noticias de prueba")');
  await visible('#inicio p:text("Análisis de la jornada")');
  assert.equal(await page.locator('#inicio [data-k="banca"]').count(), 0);
  assert.equal(await page.locator("#v2-nav button").count(), 5);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await click('[data-v2="comunidad"]');
  await visible('#feed img[src^="blob:"]');
  await click('#feed button[aria-label="Ver perfil de Ana"]');
  await visible('#pf-nombre:text("Ana")');
  await click("#pf-cerrar");
  assert.ok(imageRequests.length);
  assert.ok(imageRequests.every(request => !new URL(request.url()).searchParams.has("t") &&
    request.headers().authorization === "Bearer " + TOKEN));
  await page.fill("#p-texto", "Publicación desde el flujo de prueba");
  await click("#p-btn");
  await visible('#feed p:text("Publicación desde el flujo de prueba")');

  await click('[data-v2="inicio"]');
  await click('#v-inicio [aria-label="Ver historias de Ana"]');
  await visible('#hz-cuerpo :text("Historia deportiva")');
  await click("#hz-cerrar");
  await click('#v-inicio [aria-label="Subir una historia"]');
  await page.fill("#hz-texto", "Historia nueva");
  await click("#hz-subir");
  await page.locator("#hz-nueva").waitFor({ state: "hidden" });
  assert.ok(posts.some(post => post.historia && post.texto === "Historia nueva"));

  await click('[data-v2="perfil"]');
  await click("#perfil-abrir");
  await visible('#pf-bio:text("Me gusta el deporte.")');
  await click("#pf-cerrar");
  await click("#pf-config-abrir");
  await click('#v-configuracion a[href="#diseno"]');
  await click('[data-estilo="estadio"]');
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await visible('#ds-guardado:text("Guardado en tu cuenta")');
  assert.equal(seen.findLast(row => row[0] === "mas" && row[1] === "tema")[2].tema.estilo, "estadio");
  await click('[data-v2="perfil"]');
  await click("#pf-config-abrir");
  await click('#v-configuracion a[href="#avisos"]');
  await visible("#av-tipos .av-tipo:first-child");
  await click("#campana");
  await visible("#bj-lista .bj-vacio");
  await click("#bj-cerrar");

  await click('[data-v2="resultados"]');
  await click('#v-resultados a[href="#normal"]');
  await page.fill("#f-sel", "Registro de prueba");
  await page.fill("#f-cuota", "2.20");
  await page.fill("#f-monto", "10");
  await click('#f-estado [data-r="pierde"]');
  await click("#f-btn");
  await visible('#status:text("Guardada como perdida")');
  await click('[data-v2="resultados"]');
  await visible('#v-resultados :text("Registro de prueba")');
  assert.equal(await page.locator("#r-w").textContent(), "0");
  assert.equal(await page.locator("#r-l").textContent(), "1");
  assert.match(await page.locator("#r-net").textContent(), /10[.,]00/);
  await click('#v-resultados a[href="#mate"]');
  await visible("#mt-kpis");
  assert.ok((await page.locator("#mt-kpis").textContent()).trim());

  await click('[data-v2="hoy"]');
  await click('#v-hoy a[href="#laboratorio"]');
  await click('#v-laboratorio a[href="#melate"]');
  try { await visible('#ml-ultimo h3:text("Melate #4001")'); }
  catch (error) {
    throw new Error(JSON.stringify({ url: page.url(), errors, panel: await page.locator("#ml-panel").textContent() }), { cause: error });
  }
  await page.goto(url + "/#laboratorio");
  await click('#v-laboratorio a[href="#progol"]');
  await visible('#pg-panel :text("Equipo Norte – Equipo Sur")');

  const ready = await page.evaluate(async () => Boolean((await navigator.serviceWorker.ready).active));
  assert.equal(ready, true);
  const manifest = await fetch(url + "/manifest.webmanifest").then(r => r.json());
  assert.equal(manifest.name, "Nexo");
  assert.equal(manifest.start_url, "/#inicio");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const assets = await page.evaluate(async () => {
    const key = (await caches.keys()).find(name => /^nexo-shell-\d+$/.test(name));
    return (await (await caches.open(key)).keys()).map(entry => new URL(entry.url).pathname);
  });
  assert.ok(assets.includes("/app/theme.js") && assets.includes("/styles/global.css"));
  assert.ok(assets.every(path => !path.startsWith("/api/")));

  await click('[data-v2="perfil"]');
  await click("#pf-config-abrir");
  const secondTab = await context.newPage();
  await secondTab.goto(url+"/#inicio");
  await secondTab.locator("#v-inicio").waitFor({state:"visible"});
  const revoked = page.waitForResponse(r => r.url().endsWith("/api/web") && r.request().postDataJSON().op === "salir");
  await click("#perfil-salir");
  await revoked;
  await visible("#v-login");
  await secondTab.locator("#v-login").waitFor({state:"visible"});
  assert.equal(await secondTab.locator("#v-inicio").isHidden(),true);
  assert.equal(await page.evaluate(() => localStorage.getItem("bitacora-token")), null);
  assert.deepEqual(errors, []);
  await context.close();
});

test("invitación web, permisos y credenciales de notificaciones", async () => {
  const context = await browser.newContext();
  await context.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
  const page = await context.newPage();
  await page.goto(url + "/?invita=INVITA1#comunidad");
  await page.locator("#r-nom").fill("Luis invitado");
  assert.equal(new URL(page.url()).searchParams.has("invita"), false);
  await page.fill("#r-user", "invitado");
  await page.fill("#r-pass", "prueba123");
  await page.check("#r-ok");
  await page.click("#r-btn");
  await page.locator("#v-comunidad").waitFor({ state: "visible" });
  // This ownership check has a fixture independent of the mobile test.
  bets.push({ id: 102, usuario: "nexo", resultado: "pierde" });
  const request = (fields, token = OTHER) => fetch(url + "/api/web", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ token, ...fields }),
  });
  assert.equal((await request({ op: "admin_panel" })).status, 403);
  assert.equal(await (await request({ op: "cerrar", datos: { id: 102, resultado: "gana", usuario: "nexo" } })).json(), null);
  assert.equal(bets.find(bet => bet.id === 102)?.resultado, "pierde");
  assert.equal(seen.findLast(row => row[0] === "bot" && row[1] === "cerrar")[2].usuario, "otro");
  const feed = await (await request({ op: "feed" })).json();
  assert.equal(Object.hasOwn(feed[0].apuesta, "cobro"), false);
  assert.equal((await fetch(url + "/api/img?id=11&t=" + TOKEN)).status, 401);
  assert.equal((await fetch(url + "/api/img?id=11", { headers: { Authorization: "Bearer " + "c".repeat(64) } })).status, 401);
  const image = await fetch(url + "/api/img?id=11", { headers: { Authorization: "Bearer " + OTHER } });
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("cache-control"), "private, no-store");
  assert.equal((await fetch(url + "/api/automatizacion", { method: "POST" })).status, 401);
  process.env.NEXO_JOB_KEY = "integration-test-key";
  try {
    const summary = await fetch(url + "/api/automatizacion", {
      method: "POST", headers: { "content-type": "application/json", "x-nexo-job-key": "integration-test-key" },
      body: JSON.stringify({ op: "resumen_push" }),
    });
    assert.equal(summary.status, 200);
    assert.deepEqual(await summary.json(), { usuarios: 0, mensajes: 0 });
  } finally {
    delete process.env.NEXO_JOB_KEY;
  }
  assert.equal((await fetch(url + "/api/web", { method: "POST", body: "{" })).status, 400);
  await context.close();
});


test("Preview bloquea las integraciones privadas y los acentos mantienen contraste", async () => {
  Object.assign(process.env, { VERCEL: "1", VERCEL_ENV: "preview" });
  const previous = process.env.NEXO_ISOLATED_PREVIEW;
  delete process.env.NEXO_ISOLATED_PREVIEW;
  try {
    assert.equal((await fetch(url + "/api/web", { method: "POST", body: JSON.stringify({ op: "login" }) })).status, 503);
    assert.equal((await fetch(url + "/api/img?id=11")).status, 503);
    assert.equal((await fetch(url + "/api/automatizacion", { method: "POST" })).status, 503);
  } finally {
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    if (previous !== undefined) process.env.NEXO_ISOLATED_PREVIEW = previous;
  }
  for (const color of ["#ffffff", "#000000", "#e07a2b", "#009933", "#ff8080"]) {
    for (const dark of [false, true]) {
      const { accent, ink } = accessibleAccent(color, dark);
      assert.ok(contrast(accent, ink) >= 4.5);
      assert.ok(contrast(accent, dark ? "#151f1a" : "#eef2ef") >= 4.5);
    }
  }
});

test("marcadores con error recuperable y detalle de acceso", async () => {
  const context = await browser.newContext();
  await context.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
  const page = await context.newPage();
  const route = "**/api/hoy?*";
  await page.route(route, intercepted => intercepted.fulfill({ status: 502, json: { error: "No disponible" } }), { times: 1 });
  await page.goto(url);
  await page.click("#partidos-publicos summary");
  await page.locator('#marcadores-publicos p:text("No se pudieron cargar")').waitFor({ state: "visible" });
  await page.click("#partidos-publicos summary");
  await page.click("#partidos-publicos summary");
  await page.locator('#marcadores-publicos p:text("Visita – Local")').waitFor({ state: "visible" });
  await context.close();
});

test("PWA instalada: actualización aceptada, limpieza segura y shell sin conexión", { timeout: 25000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const oldCache = await page.evaluate(async () => {
    await caches.open("bitacora-v2-control");
    await caches.open("compartido");
    return (await caches.keys()).find(key => /^nexo-shell-\d+$/.test(key));
  });
  try {
    workerVersionOffset = 1;
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await page.locator("#nexo-update").waitFor({ state: "visible" });
    const refreshed = page.waitForEvent("framenavigated", frame => frame === page.mainFrame());
    await page.locator("#nexo-update").click();
    await refreshed;
    await page.locator("#v-login").waitFor({ state: "visible" });
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
    await page.waitForFunction(async old => !(await caches.keys()).includes(old), oldCache);
    const updated = await page.evaluate(() => caches.keys());
    assert.ok(updated.includes("bitacora-v2-control") && updated.includes("compartido"));
    const shell = await page.goto(url + "/?check=cache", { waitUntil: "domcontentloaded" });
    assert.equal(shell.fromServiceWorker(), true);
    await context.setOffline(true);
    await page.goto(url + "/?offline=1", { waitUntil: "domcontentloaded" });
    await page.locator("#v-login").waitFor({ state: "visible" });
    assert.equal(await page.evaluate(async () => Boolean(await caches.match("/api/web"))), false);
    await page.locator("#nexo-conexion").waitFor({state:"visible"});
    await context.setOffline(false);
    await page.locator("#nexo-conexion").waitFor({state:"hidden"});
    await page.locator("#nexo-config-reintentar").waitFor({state:"hidden"});
  } finally {
    workerVersionOffset = 0;
    await context.close();
  }
});

test("el enlace de recuperación se limpia y permite elegir contraseña", async () => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  const fixtureCode = "x".repeat(64);
  let retryConfig = true;
  await page.route("**/api/web", async route => {
    const { op, datos } = route.request().postDataJSON();
    if (op === "nexo_config" && retryConfig) {
      retryConfig = false;
      return route.fulfill({status:503,json:{error:"Temporal"}});
    }
    if (op === "nexo_config") return route.fulfill({ json: { correo: true, disponible: true } });
    if (op === "nexo_restablecer") {
      assert.equal(datos.codigo, fixtureCode);
      assert.equal(datos.nueva, "una-clave-de-prueba");
      return route.fulfill({ json: { aviso: "Contraseña actualizada. Inicia sesión de nuevo." } });
    }
    return route.continue();
  });
  await page.goto(url + "/#auth=restablecer&codigo=" + fixtureCode);
  await page.locator("#nexo-config-reintentar").waitFor();
  assert.equal(new URL(page.url()).hash, "");
  await page.click("#nexo-config-reintentar");
  await page.locator("#nexo-auth-dialog[open]").waitFor({ state: "visible" });
  assert.equal(new URL(page.url()).hash, "");
  assert.equal(await page.locator("#l-user").getAttribute("type"), "email");
  await page.fill("#nexo-auth-nueva", "una-clave-de-prueba");
  await page.click("#nexo-auth-aplicar");
  await page.locator('#nexo-auth-estado:text("Contraseña actualizada")').waitFor({ state: "visible" });
  assert.equal(await page.locator("#nexo-auth-nueva").inputValue(), "");
  await context.close();
});

test("el acceso y el diálogo de contraseña caben con el teclado en un móvil estrecho", async () => {
  const context=await browser.newContext({...devices["Pixel 7"],viewport:{width:320,height:360},reducedMotion:"reduce"});
  try {
    const page=await context.newPage();
    await page.route("**/api/web", route=>route.request().postDataJSON().op==="nexo_config"
      ? route.fulfill({json:{correo:true,disponible:true,solo_consulta:true}}) : route.continue());
    await page.goto(url);
    const field=page.locator("#l-user[type=email]");
    await field.focus();
    const bounds=await page.evaluate(()=>{
      const label=document.querySelector('label:has(#l-user) > span');
      window.scrollTo(0,label.getBoundingClientRect().top+window.scrollY-20);
      return new Promise(resolve=>requestAnimationFrame(()=>{
        const text=label.getBoundingClientRect(), brand=document.querySelector("#marca .nx-logo").getBoundingClientRect();
        resolve({overlap:text.top<brand.bottom && text.bottom>brand.top});
      }));
    });
    assert.equal(bounds.overlap,false);
    await page.goto(url+"/?fixture=recuperacion#auth=restablecer&codigo="+"x".repeat(64));
    const dialog=page.locator("#nexo-auth-dialog[open]");
    await dialog.waitFor({timeout:6000});
    const fit=await dialog.evaluate(el=>{
      const title=el.querySelector("h2");
      const range=document.createRange();
      range.selectNodeContents(title);
      const glyphs=range.getBoundingClientRect(), panel=el.getBoundingClientRect();
      const padding=parseFloat(getComputedStyle(el).paddingInlineStart);
      return padding>=16 && glyphs.left>=panel.left+padding-1 && glyphs.right<=panel.right-padding+1
        && el.scrollWidth<=el.clientWidth+1;
    });
    assert.equal(fit,true);
    await page.locator("#nexo-auth-cerrar").scrollIntoViewIfNeeded();
    await page.locator("#nexo-auth-cerrar").click();
    await dialog.waitFor({state:"hidden"});
  } finally {await context.close();}
});

test("Fase 5 guarda perfil privado y sincroniza cambios de diseño entre dispositivos", { timeout: 45000 }, async () => {
  let owner = { nombre:"Luis de prueba", bio:"Antes", frase:"" };
  let design = { modo:"oscuro" };
  const media = { avatar:null, portada:null };
  const sample = fileURLToPath(new URL("./visual/foto-prueba.jpg", import.meta.url));
  const operations = [];
  const contexts = [];
  async function signIn() {
    const context = await browser.newContext({ ...devices["Pixel 7"] });
    contexts.push(context);
    await context.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.route("**/api/web", async route => {
      const { op, datos } = route.request().postDataJSON();
      const capacidades_personales = ["perfil_texto", "tema", "fav", "avatar", "portada"];
      if (op === "nexo_config") return route.fulfill({ json:{ correo:true, disponible:true, solo_consulta:true } });
      if (op === "perfil") return route.fulfill({ json:{ nombre:owner.nombre, tema:design, capacidades_personales } });
      if (op === "perfil_ver" && datos.uid === "luis") return route.fulfill({ json:{
        uid:"luis", mio:true, desde:"2026-01-01", nombre:owner.nombre,
        foto:media.avatar, perfil:{ bio:owner.bio, frase:owner.frase, portada_foto:media.portada }, muro:[], capacidades_personales,
      } });
      if (op === "perfil_texto") {
        owner = datos.perfil;
        operations.push(op);
        return route.fulfill({ json:{ ok:true } });
      }
      if (op === "tema") {
        design = { ...design, ...datos.tema };
        operations.push(op);
        return route.fulfill({ json:{ ok:true } });
      }
      if (op === "avatar" || op === "portada") {
        if (datos.imagen !== null) assert.match(datos.imagen, /^data:image\/jpeg;base64,/);
        media[op] = datos.imagen;
        operations.push(op);
        return route.fulfill({ json:{ ok:true } });
      }
      return route.continue();
    });
    await page.goto(url);
    await page.locator("#l-user[type=email]").waitFor();
    await page.fill("#l-user", "fixture@example.test");
    await page.fill("#l-pass", "prueba123");
    await page.click("#l-btn");
    await page.locator('#inicio .nexo-match').waitFor();
    return page;
  }

  try {
    const first = await signIn();
    await first.click('[data-v2="perfil"]');
    await first.click("#perfil-abrir");
    await first.click("#pf-editar");
    assert.equal(await first.locator("#pf-e-visual").isVisible(), false);
    assert.equal(await first.locator("#pf-e-privacidad").isVisible(), false);
    await first.fill("#pf-e-nombre", "Luis del estadio");
    await first.fill("#pf-e-bio", "Historia de prueba");
    await first.click("#pf-e-guardar");
    await first.locator('#pf-bio:text("Historia de prueba")').waitFor();
    await first.locator("#pf-in-av").setInputFiles(sample);
    await first.waitForFunction(() => document.getElementById("pf-av").style.backgroundImage.includes("data:image/jpeg"));
    await first.locator("#pf-in-portada").setInputFiles(sample);
    await first.locator("#pf-acom").waitFor();
    await first.click("#pf-acom-ok");
    await first.locator("#pf-quitar-portada").waitFor();
    assert.match(media.portada, /^data:image\/jpeg;base64,/);
    await first.click("#pf-quitar-avatar");
    await first.waitForFunction(() => !document.getElementById("pf-av").style.backgroundImage.includes("data:image/jpeg"));
    assert.equal(media.avatar, null);
    await first.click("#pf-cerrar");
    await first.evaluate(() => document.querySelector('#menu-items [data-v="diseno"]').click());
    await first.click('#ds-estilos [data-estilo="libreta"]');
    await first.locator('#ds-guardado:text("Guardado en tu cuenta")').waitFor();
    assert.equal(design.estilo, "libreta");
    const second = await signIn();
    await second.waitForFunction(() => document.documentElement.dataset.estilo === "libreta");
    await second.click('[data-v2="perfil"]');
    await second.locator('#pf-tj-nom:text("Luis del estadio")').waitFor();
    assert.deepEqual(operations, ["perfil_texto", "avatar", "portada", "avatar", "tema"]);
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});

test("Fase 5 marca todos los avisos y conserva el historial y el contador si el servidor rechaza la escritura", async () => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  let noLeidas = 105;
  let allowed = false;
  try {
    await context.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.route("**/api/web", async route => {
      const { op } = route.request().postDataJSON();
      if (op === "nexo_config") return route.fulfill({ json:{ correo:true, disponible:true, solo_consulta:true } });
      if (op === "bandeja_n") return route.fulfill({ json:{ n:noLeidas } });
      if (op === "bandeja") return route.fulfill({ json:{
        no_leidas:noLeidas, permisos:["bandeja_leer_todo"],
        lista:[{ id:"1", tipo:"resultados", titulo:"Un aviso conservado",
          creado:new Date().toISOString(), leido:noLeidas ? null : new Date().toISOString() }],
      } });
      if (op === "bandeja_leer_todo") {
        if (!allowed) return route.fulfill({ status:403, json:{ error:"Permiso no disponible." } });
        noLeidas = 0;
        return route.fulfill({ json:{ ok:true } });
      }
      return route.continue();
    });
    await page.goto(url);
    await page.locator("#l-user[type=email]").waitFor();
    await page.fill("#l-user", "fixture@example.test");
    await page.fill("#l-pass", "prueba123");
    await page.click("#l-btn");
    await page.click("#campana");
    await page.locator('#campana-n:text("99+")').waitFor();
    await page.click("#bj-leer");
    await page.locator('#bj-estado:text("Permiso no disponible.")').waitFor();
    assert.equal(await page.locator("#campana-n").textContent(), "99+");
    assert.equal(await page.locator(".bj-item.nuevo").count(), 1);
    allowed = true;
    await page.click("#bj-leer");
    await page.locator('#bj-estado:text("Avisos marcados como leídos.")').waitFor();
    assert.equal(await page.locator("#campana-n").isHidden(), true);
    assert.equal(await page.locator(".bj-item.nuevo").count(), 0);
    assert.match(await page.locator(".bj-item").textContent(), /Un aviso conservado/);
  } finally {
    await context.close();
  }
});

test("Fase 5 permite crear, comentar, responder, editar y archivar una publicación privada desde Comunidad", async () => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const comments = [];
  let item, archived = false;
  try {
    await context.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    const page = await context.newPage();
    page.on("dialog", dialog => dialog.accept());
    await page.route("**/api/web", async route => {
      const { op, datos } = route.request().postDataJSON();
      if (op === "nexo_config") return route.fulfill({ json:{ correo:true, disponible:true, solo_consulta:true } });
      if (op === "perfil") return route.fulfill({ json:{ nombre:"Prueba", publicaciones_permanentes:true } });
      if (op === "publicaciones_nexo") return route.fulfill({ json:{
        lista:item && !archived ? [item] : [], siguiente:null,
        permisos:["publicar_permanente", "editar_publicacion", "archivar_publicacion"],
        comentarios:true,
      } });
      if (op === "comentarios_nexo") return route.fulfill({ json:{
        lista:comments.filter(comment => datos.padre === comment.padre), comentar:true, archivar:true, siguiente:null,
      } });
      if (op === "comentar") {
        comments.push({ ...datos, mio:true });
        return route.fulfill({ json:{ id:datos.id } });
      }
      if (op === "publicar_permanente") {
        assert.equal(datos.visibilidad, "privada");
        item = { ...datos, version:1, creada:new Date().toISOString(), mio:true };
        return route.fulfill({ json:{ id:item.id } });
      }
      if (op === "editar_publicacion") {
        assert.equal(datos.version, 1);
        item = { ...item, ...datos, version:2 };
        return route.fulfill({ json:{ id:item.id } });
      }
      if (op === "archivar_publicacion") {
        assert.equal(datos.version, 2);
        archived = true;
        return route.fulfill({ json:{ id:item.id } });
      }
      return route.continue();
    });
    await page.goto(url);
    await page.locator("#l-user[type=email]").waitFor();
    await page.fill("#l-user", "fixture@example.test");
    await page.fill("#l-pass", "prueba123");
    await page.click("#l-btn");
    await page.click('[data-v2="comunidad"]');
    await page.locator("#nx-posts-form").waitFor();
    await page.evaluate(() => {
      document.getElementById("v-comunidad").style.minHeight = "1900px";
      window.scrollTo({ top:1000, behavior:"instant" });
    });
    await page.click("#pub-flotante");
    await page.locator("#nx-posts-form.hoja").waitFor();
    assert.equal(await page.locator("#pub").isHidden(), true);
    await page.fill("#nx-posts-texto", "<img> Análisis privado");
    await page.click("#nx-posts-enviar");
    await page.locator("#nx-posts-form.hoja").waitFor({ state:"detached" });
    const card = page.locator("#nx-posts-lista article");
    await card.waitFor();
    assert.match(await card.textContent(), /<img> Análisis privado/);
    assert.equal(await card.locator("img").count(), 0);
    await card.getByText("Comentarios", { exact:true }).click();
    await card.getByRole("textbox", { name:"Escribe un comentario" }).fill("Un comentario");
    await card.getByRole("button", { name:"Comentar" }).click();
    await card.getByText("Un comentario", { exact:true }).waitFor();
    await card.getByText("Respuestas", { exact:true }).click();
    await card.getByRole("textbox", { name:"Escribe tu respuesta" }).fill("<b> Una respuesta");
    await card.getByRole("button", { name:"Responder" }).click();
    await card.getByText("<b> Una respuesta", { exact:true }).waitFor();
    assert.equal(comments[1].padre, comments[0].id);
    await card.getByRole("button", { name:"Editar" }).click();
    await page.fill("#nx-posts-texto", "Análisis corregido");
    await page.click("#nx-posts-enviar");
    await card.getByText("Análisis corregido", { exact:true }).waitFor();
    await card.getByRole("button", { name:"Archivar" }).click();
    await page.locator("#nx-posts-lista .empty").waitFor();
    assert.equal(archived, true);
  } finally {
    await context.close();
  }
});

test("Nexo Social conecta el perfil, solicitudes, búsqueda, guardados, reportes y bloqueo", async () => {
  const context = await browser.newContext({ ...devices["Pixel 7"], viewport:{ width:390, height:844 } });
  const own = { id:"abcd0000-1000-4000-b000-000000000001", alias:"mi_perfil", nombre:"Mi perfil", privado:true, puede_ver:true };
  const other = { id:"abcd0000-1000-4000-b000-000000000002", alias:"otra_cuenta", nombre:"Otra cuenta", privado:true, puede_ver:false };
  const post = { id:"abcd0000-1000-4000-b000-000000000003", autor:other.nombre, autor_id:other.id, texto:"Análisis público",
    visibilidad:"comunidad", creada:new Date().toISOString(), version:1 };
  const permisos = ["social_perfil","social_seguir","social_solicitudes","social_guardar","social_bloquear","social_reportar","social_moderar"];
  let follow, saved = false, blocked = false, incoming = true, reported, moderation;
  let story, liked = false;
  const profilesSaved = [];
  try {
    await context.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    const page = await context.newPage();
    page.on("dialog", dialog => dialog.accept());
    await page.route("**/api/web", async route => {
      const { op, datos } = route.request().postDataJSON();
      if (op === "nexo_config") return route.fulfill({ json:{ correo:true, disponible:true, solo_consulta:true, interacciones:true } });
      if (op === "perfil") return route.fulfill({ json:{ nombre:own.nombre, publicaciones_permanentes:true, social:true } });
      if (op === "interacciones") {
        if (datos.accion === "historias") return route.fulfill({ json:{ permisos:["publicar","archivar"], historias:story ? [story] : [] } });
        if (datos.accion === "publicar") story = { ...datos, mia:true, creada:new Date().toISOString() };
        if (datos.accion === "archivar") story = null;
        if (datos.accion === "reaccionar") liked = datos.activa;
        return route.fulfill({ json:{ id:datos.id } });
      }
      if (op === "social_perfil_leer") {
        const mio = !datos.id;
        return route.fulfill({ json:{ mio, perfil:mio ? own : { ...other, seguimiento:follow }, permisos } });
      }
      if (op === "social_perfil_guardar") {
        profilesSaved.push(datos);
        if (datos.consulta === "ocupado") return route.fulfill({ status:409, json:{ error:"Ese nombre de usuario ya está ocupado." } });
        own.alias = datos.consulta;
        return route.fulfill({ json:{ ok:true } });
      }
      if (op === "social_personas") {
        const matches = datos.modo === "buscar" ? (datos.consulta === "ot" && !blocked)
          : datos.modo === "bloqueados" ? blocked : datos.modo === "solicitudes" && incoming;
        return route.fulfill({ json:{ lista:matches ? [other] : [], siguiente:null } });
      }
      if (op === "social_seguimiento") {
        follow = datos.modo === "seguir" ? "pendiente" : "retirado";
        return route.fulfill({ json:{ ok:true } });
      }
      if (op === "social_responder") {
        assert.equal(datos.modo,"aceptar");
        incoming = false;
        return route.fulfill({ json:{ ok:true } });
      }
      if (op === "social_bloqueo") {
        blocked = datos.modo === "bloquear";
        return route.fulfill({ json:{ ok:true } });
      }
      if (op === "publicaciones_nexo") return route.fulfill({ json:{
        lista:!blocked && datos.modo !== "perfil" && (datos.modo !== "guardados" || saved)
          ? [{ ...post, guardado:saved, reaccion:{ habilitada:true, mia:liked, total:liked ? 1 : 0 } }] : [],
        permisos, siguiente:null, comentarios:true,
      } });
      if (op === "social_guardado") {
        saved = datos.modo === "guardar";
        return route.fulfill({ json:{ ok:true } });
      }
      if (op === "social_reporte") {
        reported = datos;
        return route.fulfill({ json:{ ok:true } });
      }
      if (op === "social_moderacion") return route.fulfill({ json:{
        lista:moderation ? [] : [{ id:post.id, tipo:"publicacion", motivo:"spam", estado:"pendiente", muestra:"Análisis público" }],
      } });
      if (op === "social_moderar") {
        moderation = datos.modo;
        return route.fulfill({ json:{ ok:true } });
      }
      return route.continue();
    });
    await page.goto(url);
    await page.locator("#l-user[type=email]").waitFor();
    await page.fill("#l-user", "fixture@example.test");
    await page.fill("#l-pass", "prueba123");
    await page.click("#l-btn");
    await page.click('[data-v2="comunidad"]');
    const card = page.locator("#nx-posts-lista article");
    await card.getByRole("button",{name:"Me gusta · 0"}).click();
    await card.getByRole("button",{name:"Me gusta · 1",pressed:true}).waitFor();
    await card.getByRole("button",{name:"Me gusta · 1"}).click();
    await card.getByRole("button",{name:"Me gusta · 0",pressed:false}).waitFor();
    const stories = page.locator("#nx-historias-nexo");
    await stories.locator("textarea").fill("<b>Historia nueva</b>");
    await stories.getByRole("button",{name:"Publicar historia"}).click();
    await stories.getByText("<b>Historia nueva</b>",{exact:true}).waitFor();
    assert.equal(story.visibilidad,"privada");
    await stories.getByRole("button",{name:"Archivar historia"}).click();
    await stories.getByText("No hay historias vigentes.").waitFor();
    await card.getByRole("button", { name:"Guardar publicación" }).click();
    await page.selectOption("#nx-posts-modo","guardados");
    await card.getByRole("button", { name:"Quitar de guardadas" }).waitFor();
    assert.equal(saved,true);
    await card.getByRole("button", { name:"Reportar publicación" }).click();
    const dialog = page.locator("#nx-social-reporte");
    await dialog.locator("[name=motivo]").selectOption("spam");
    await dialog.getByRole("button", { name:"Enviar reporte" }).click();
    await dialog.getByText("Reporte enviado.").waitFor();
    assert.deepEqual(reported,{ id:post.id, tipo:"publicacion", motivo:"spam", detalle:"" });
    await dialog.getByRole("button", { name:"Cerrar" }).click();
    await page.click("#nx-social-buscar-comunidad");
    await page.fill("#nx-social-consulta","ot");
    await page.locator("#nx-social-busqueda").getByRole("button", { name:"Buscar", exact:true }).click();
    await page.locator("#nx-social-lista").getByRole("button", { name:"Ver perfil" }).click();
    await page.getByRole("button", { name:"Solicitar seguimiento" }).click();
    await page.getByRole("button", { name:"Cancelar solicitud" }).waitFor();
    await page.getByRole("button", { name:"Mi perfil", exact:true }).click();
    await page.click("#pf-config-abrir");
    await page.click("#cf-privacidad");
    const alias = page.locator("#nx-social-alias");
    const privacy = page.locator("#nx-social-privado");
    const saveProfile = page.locator("#nx-social-config [type=submit]");
    await privacy.waitFor();
    const switchSize = await privacy.boundingBox();
    assert.equal(await privacy.getAttribute("role"), "switch");
    assert.ok(switchSize && switchSize.width <= 60 && switchSize.height <= 40, JSON.stringify(switchSize));
    await alias.fill("alias-no");
    await saveProfile.click();
    await page.locator("#nx-social-alias-estado").filter({ hasText:"Usa de 3 a 24" }).waitFor();
    assert.equal(profilesSaved.length, 0);
    await alias.fill("  OCUPADO  ");
    assert.equal(await page.locator("#nx-social-alias-vista").textContent(), "@ocupado");
    await saveProfile.click();
    await page.locator("#nx-social-alias-estado").filter({ hasText:"Ese nombre de usuario ya está ocupado." }).waitFor();
    assert.equal(await alias.inputValue(), "  OCUPADO  ");
    await alias.fill("  Nuevo_ALIAS  ");
    await saveProfile.click();
    await page.getByText("Privacidad y nombre de usuario guardados.").waitFor();
    assert.deepEqual(profilesSaved.map(p => p.consulta), ["ocupado", "nuevo_alias"]);
    assert.equal(await page.locator("#nx-social-resumen").getByText("@nuevo_alias").count(), 1);
    await page.selectOption("#nx-social-modo", "solicitudes");
    await page.getByRole("button", { name:"Aceptar", exact:true }).click();
    await page.locator("#nx-social-lista .empty").waitFor();
    assert.equal(incoming,false);
    await page.getByText("Moderación de Nexo", { exact:true }).click();
    await page.locator("#nx-social-mod-lista").getByRole("button", { name:"Ocultar", exact:true }).click();
    await page.getByText("No hay reportes en esta lista.", { exact:true }).waitFor();
    assert.equal(moderation,"ocultado");
    await page.click('[data-v2="comunidad"]');
    await card.getByRole("button", { name:other.nombre }).click();
    await page.getByRole("button", { name:"Bloquear", exact:true }).click();
    await page.selectOption("#nx-social-modo", "bloqueados");
    await page.getByRole("button", { name:"Desbloquear", exact:true }).click();
    await page.locator("#nx-social-lista .empty").waitFor();
    assert.equal(blocked,false);
  } finally {
    await context.close();
  }
});

test("la Bitácora personal guarda, edita, cierra, archiva y descarga registros solo cuando está habilitada", async () => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const records = [];
  try {
    await context.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.route("**/api/web", async route => {
      const { op, datos } = route.request().postDataJSON();
      if (op === "nexo_config") return route.fulfill({ json:{ correo:true, disponible:true, solo_consulta:true, bitacora_personal:true } });
      if (op !== "bitacora_personal") return route.continue();
      if (datos.accion === "listar") return route.fulfill({ json:{
        registros:records.filter(row => row.archivado === datos.archivado), cursor:null,
        resumen:{ neto:0, ganadas:0, perdidas:0, nulas:0, pendientes:0, movimientos:0 },
        permisos:["leer","crear","editar","resultados","archivar","movimientos"],
      } });
      if (["crear","movimiento"].includes(datos.accion)) {
        records.push({ ...datos, tipo:datos.accion === "crear" ? "apuesta" : datos.tipo,
          resultado:datos.accion === "crear" ? "pendiente" : null, archivado:false, version:1 });
        return route.fulfill({ json:records.at(-1) });
      }
      const row = records.find(record => record.id === datos.id);
      assert.equal(datos.version,row.version);
      Object.assign(row,datos,{version:row.version+1});
      return route.fulfill({ json:row });
    });
    await page.goto(url);
    await page.locator("#l-user[type=email]").waitFor();
    await page.fill("#l-user","fixture@example.test");
    await page.fill("#l-pass","prueba123");
    await page.click("#l-btn");
    await page.click('[data-v2="resultados"]');
    await page.locator("#v-resultados").getByRole("link", { name:"Mis apuestas" }).click();
    const panel = page.locator("#bp-panel");
    await panel.getByRole("button",{name:"Nuevo registro"}).click();
    await page.fill("#bp-concepto","Registro inicial");
    await page.fill("#bp-monto","30");
    await page.fill("#bp-cuota","2.1");
    await page.click("#bp-guardar");
    const card = panel.locator("article").filter({ hasText:"Registro inicial" });
    await card.getByRole("button",{name:"Editar"}).click();
    await page.fill("#bp-concepto","Registro editado");
    await page.click("#bp-guardar");
    const edited = panel.locator("article").filter({ hasText:"Registro editado" });
    await edited.getByRole("combobox").selectOption("ganada");
    await edited.getByRole("button",{name:"Guardar resultado"}).click();
    await edited.locator("p").filter({hasText:"Ganada"}).waitFor();
    await edited.getByRole("button",{name:"Archivar",exact:true}).click();
    await panel.getByText("Registro archivado.").waitFor();
    await page.selectOption("#bp-archivo","archivados");
    await edited.getByRole("button",{name:"Restaurar"}).click();
    await panel.getByText("Registro restaurado.").waitFor();
    await page.selectOption("#bp-archivo","activos");
    await edited.waitFor();
    await panel.getByRole("button",{name:"Nuevo registro"}).click();
    await page.selectOption("#bp-tipo","retiro");
    await page.fill("#bp-concepto","Retiro de prueba");
    await page.fill("#bp-monto","10");
    await page.click("#bp-guardar");
    await panel.getByText("Retiro de prueba").waitFor();
    const [download] = await Promise.all([page.waitForEvent("download"),page.click("#bp-exportar")]);
    const csv = await readFile(await download.path(),"utf8");
    assert.match(csv,/Registro editado/);
    assert.match(csv,/Retiro de prueba/);
  } finally { await context.close(); }
});

test("Web Push distingue programación, aceptación y diagnóstico del dispositivo", async () => {
  const context = await browser.newContext({ ...devices["Pixel 7"], serviceWorkers:"block" });
  let device, queued, preferences, status, events=false;
  try {
    await context.addInitScript(() => {
      let sub;
      class TestNotification {
        static permission = "default";
        static async requestPermission() {
          this.permission = "granted";
          return this.permission;
        }
      }
      Object.defineProperty(window,"Notification",{configurable:true,value:TestNotification});
      if (!("PushManager" in window)) Object.defineProperty(window,"PushManager",{configurable:true,value:class {}});
      const fake = { active:true, pushManager:{
        getSubscription:async () => sub,
        subscribe:async options => sub = {
          options,
          toJSON:() => ({endpoint:"https://fcm.googleapis.com/fcm/send/fixture",keys:{ p256dh:"fixture",auth:"fixture" }}),
          unsubscribe:async () => { sub = null; return true; },
        },
      } };
      Object.defineProperty(navigator.serviceWorker,"getRegistration",{configurable:true,value:async () => fake});
    });
    const page = await context.newPage();
    await page.route("**/api/web", async route => {
      const { op, datos } = route.request().postDataJSON();
      if (op === "nexo_config") return route.fulfill({json:{correo:true,disponible:true,solo_consulta:true,push_nexo:true}});
      if (op !== "push_nexo") return route.continue();
      if (datos.accion === "estado") return route.fulfill({json:{
        llave:"A".repeat(87),envio:true,tipos:preferences?.tipos||[],desde:preferences?.desde??null,hasta:preferences?.hasta??null,
        zona:"America/Mexico_City",dispositivos:device?[{id:device.id,nombre:device.nombre}]:[], eventos:events,
      }});
      if (datos.accion === "alta") device = datos;
      if (datos.accion === "preferencias") preferences = datos;
      if (datos.accion === "diagnostico") return route.fulfill({json:{
        suscrito:Boolean(device),coincide:Boolean(device && datos.huella?.length === 64),
        suscrito_en:device && new Date().toISOString(),prueba:status,
      }});
      if (datos.accion === "programar" && datos.id === device.id) {
        queued = datos.demora;
        status = {id:"708b8da9-0537-4539-a72d-5e8bdb303be3",estado:queued ? "programada" : "aceptada",
          http:queued ? null : 201,programada:new Date().toISOString()};
      }
      if (datos.accion === "baja") device = null;
      if (datos.accion === "destino") return route.fulfill({json:events
        ? {tipo:"noticia",titulo:"<b>Noticia ficticia</b>",enlace:"https://www.espn.com.mx/futbol/nota/_/id/940"}
        : {tipo:"comentario",texto:"Publicación visible",comentario:"<b>Comentario de prueba</b>"}});
      return route.fulfill({json:{ok:true}});
    });
    await page.goto(url);
    await page.locator("#l-user[type=email]").waitFor();
    await page.fill("#l-user","fixture@example.test");
    await page.fill("#l-pass","prueba123");
    await page.click("#l-btn");
    await page.click('[data-v2="perfil"]');
    await page.click("#pf-config-abrir");
    await page.locator('#v-configuracion a[href="#avisos"]').click();
    assert.equal(await page.locator("#np-prueba").isHidden(),true);
    assert.equal(await page.locator("#np-eventos").isHidden(),true);
    await page.click("#np-activar");
    await page.getByText("Este dispositivo está registrado y tiene permiso.").waitFor();
    assert.equal(await page.locator('.menu-item[data-v="retos"]').first().evaluate(e=>getComputedStyle(e).display),"none");
    await page.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent("message",{data:{tipo:"suscripcion"}})));
    await page.getByText(/Cambió la suscripción/).waitFor();
    await page.click("#np-actualizar");
    await page.getByText("Este dispositivo está registrado y tiene permiso.").waitFor();
    assert.ok(await page.evaluate(()=>document.getElementById("np-preferencias").getBoundingClientRect().top >=
      document.getElementById("np-prueba").getBoundingClientRect().bottom));
    await page.getByRole("switch",{name:"Comentarios en tus publicaciones"}).check();
    await page.getByRole("switch",{name:"Horario de silencio"}).check();
    await page.fill("#np-desde","22:00");
    await page.fill("#np-hasta","07:00");
    await page.getByRole("button",{name:"Guardar preferencias"}).click();
    await page.getByText("Preferencias guardadas.",{exact:true}).waitFor();
    assert.equal(preferences.desde,1320);
    assert.equal(preferences.hasta,420);
    assert.deepEqual(preferences.tipos,["comentario"]);
    await page.click("#np-prueba");
    await page.getByText("Prueba programada en 30 segundos. Puedes cerrar Nexo.").waitFor();
    assert.equal(queued,30);
    await page.getByText("Recepción en este dispositivo pendiente de confirmación.").waitFor();
    await page.click("#np-inmediata");
    await page.getByText(/Aceptada por el proveedor.*HTTP 201/).waitFor();
    assert.equal(queued,0);
    await page.getByText("Recepción en este dispositivo pendiente de confirmación.").waitFor();
    await page.locator("#np-lista").getByRole("button",{name:"Desactivar"}).click();
    await page.getByText("Dispositivo desactivado.",{exact:true}).waitFor();
    assert.equal(device,null);
    assert.equal(await page.evaluate(()=>localStorage.getItem("nexo-push-dispositivo")),null);
    await page.evaluate(()=>{ Notification.permission="denied"; });
    await page.click("#np-actualizar");
    await page.getByText(/Las notificaciones están bloqueadas/).waitFor();
    assert.equal(await page.locator("#np-activar").isHidden(),true);
    await page.goto(url + "/?push=708b8da9-0537-4539-a72d-5e8bdb303be3#inicio");
    await page.locator("#np-destino").getByText("<b>Comentario de prueba</b>",{exact:true}).waitFor();
    await page.locator("#np-destino").getByRole("button",{name:"Cerrar"}).click();
    events = true;
    await page.goto(url + "/#avisos");
    await page.getByRole("switch",{name:"Noticias de tu equipo favorito"}).check();
    await page.getByRole("button",{name:"Guardar preferencias"}).click();
    await page.getByText("Preferencias guardadas.",{exact:true}).waitFor();
    assert.ok(preferences.tipos.includes("noticia"));
    await page.goto(url + "/?push=708b8da9-0537-4539-a72d-5e8bdb303be3#inicio");
    await page.locator("#np-destino").getByText("<b>Noticia ficticia</b>",{exact:true}).waitFor();
    assert.equal(await page.getByRole("link",{name:"Leer en ESPN"}).getAttribute("href"),"https://www.espn.com.mx/futbol/nota/_/id/940");
  } finally { await context.close(); }
});

test("una invitada verifica correo, omite preferencias y guarda su perfil en la bienvenida móvil", async () => {
  const context=await browser.newContext({...devices["Pixel 7"],serviceWorkers:"block"});
  let enrollment,registered=false, journalEnabled=false, networkEnabled=false, posted;
  let failProfile=true, failTeam=false;
  const mutations=[];
  const favorite={k:"7.1",nombre:"Guadalajara",liga:"Liga MX",intensidad:"poco"};
  let profile={invitado:true,bienvenida:false,privado:true,tema:{},capacidades_personales:["perfil_texto","tema","fav"]};
  try {
    const page=await context.newPage();
    await page.route("**/api/web", async route=>{
      const {op,datos}=route.request().postDataJSON();
      if (op==="nexo_config") return route.fulfill({json:{correo:true,disponible:true,solo_consulta:true,beta_invitaciones:true,
        bitacora_personal:journalEnabled,beta_fotos:networkEnabled}});
      if (op==="registro") {enrollment=datos;return route.fulfill({json:{aviso:"Revisa tu correo para continuar."}});}
      if (op==="nexo_activar_invitado") {
        assert.equal(datos.codigo,"a".repeat(64));
        assert.equal(datos.nueva,"Clave-ficticia-2026");
        registered=true;return route.fulfill({json:{token:"nexo-cookie",aviso:"Correo confirmado."}});
      }
      if (op==="todas" && registered) return route.fulfill({json:{invitado:true,nombre:profile.nombre,bitacora:journalEnabled,social:networkEnabled}});
      if (op==="bitacora_personal" && journalEnabled) return route.fulfill({json:{registros:[],permisos:["leer","crear"],
        resumen:{neto:0,ganadas:0,perdidas:0,nulas:0,pendientes:0,movimientos:0}}});
      if (op==="perfil" && registered) return route.fulfill({json:{...profile,social:networkEnabled,publicaciones_permanentes:networkEnabled}});
      if (networkEnabled && op==="feed") assert.fail("La invitada no usa el feed legado");
      if (networkEnabled && op==="publicaciones_nexo") return route.fulfill({json:{
        permisos:["publicar_permanente"],lista:posted ? [{...posted,autor:"Invitada Móvil",mio:true,creada:new Date().toISOString(),version:1,tiene_foto:true}] : [],
      }});
      if (networkEnabled && op==="publicar_permanente") {
        posted=datos;
        return route.fulfill({json:{id:datos.id}});
      }
      if (op==="sugerir" && registered) {
        assert.equal(datos.texto,"Guadalajara");
        return route.fulfill({json:[favorite,{k:"7.2",nombre:"Atlas",liga:"Liga MX"}]});
      }
      if (op==="fav" && registered) {
        mutations.push(op);
        if (failTeam) return route.fulfill({status:502,json:{error:"No se pudo consultar el equipo."}});
        assert.equal(datos.k,favorite.k);
        profile.equipo_fav=favorite;
        return route.fulfill({json:{ok:true}});
      }
      if (op==="experiencia" && registered) {
        mutations.push(op);profile.experiencia_visual=datos.experiencia;
        return route.fulfill({json:{ok:true}});
      }
      if (op==="bienvenida" && registered) {
        mutations.push(op);
        if (failProfile) return route.fulfill({status:503,json:{error:"No se pudo guardar el perfil. Intenta de nuevo."}});
        profile={...profile,...datos,bienvenida:true};
        return route.fulfill({json:{ok:true}});
      }
      if (registered) return route.fulfill({status:403,json:{error:"Ruta histórica bloqueada."}});
      return route.continue();
    });
    await page.goto(url);
    await page.locator('html[data-beta-invitaciones="1"]').waitFor({state:"attached"});
    const invitation=page.locator("#reg-det");
    await invitation.locator("summary").click();
    await page.fill("#r-cod","A".repeat(32));
    await page.fill("#nx-reg-email","invitada@example.test");
    await page.check("#r-ok");
    await page.getByRole("button",{name:"Verificar invitación"}).click();
    await page.getByText("Revisa tu correo para continuar.").waitFor();
    assert.equal(enrollment.codigo.length,32);
    assert.equal(enrollment.pass,"");
    await page.goto(url+"/?correo=fixture#auth=activar-invitado&codigo="+"a".repeat(64));
    await page.getByRole("heading",{name:"Verifica tu correo y crea una contraseña"}).waitFor();
    assert.equal(new URL(page.url()).hash,"");
    await page.fill("#nexo-auth-nueva","Clave-ficticia-2026");
    await page.getByRole("button",{name:"Entrar a Nexo"}).click();
    await page.getByRole("heading",{name:"Bienvenido a Nexo"}).waitFor();
    await page.setViewportSize({width:320,height:420});
    const bounds=await page.locator("#nx-bienvenida").evaluate(dialog=>{
      const panel=dialog.getBoundingClientRect(), title=dialog.querySelector("h2").getBoundingClientRect();
      return {outer:panel.left,inner:title.left-panel.left,bottom:panel.bottom,
        horizontalOverflow:dialog.scrollWidth-dialog.clientWidth, scrollable:dialog.scrollHeight>dialog.clientHeight};
    });
    assert.ok(bounds.outer>=12 && bounds.inner>=12 && bounds.bottom<=420 && bounds.horizontalOverflow===0 && bounds.scrollable);
    await page.fill("#nx-bienvenida-nombre","  Invitada Móvil  ");
    const refresh=page.waitForResponse(r=>r.url().endsWith("/api/web") && r.request().postDataJSON()?.op==="perfil");
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await refresh;
    await page.waitForLoadState("networkidle");
    assert.equal(await page.inputValue("#nx-bienvenida-nombre"),"  Invitada Móvil  ");
    await page.fill("#nx-bienvenida-busqueda"," Guadalajara ");
    await page.locator("#nx-bienvenida-busqueda").press("Enter");
    await page.getByText("Elige un equipo de la lista.").waitFor();
    assert.deepEqual(mutations,[]);
    assert.equal(await page.inputValue("#nx-bienvenida-equipo"),"");
    assert.equal(await page.inputValue("#nx-bienvenida-experiencia"),"");
    await page.getByRole("button",{name:"Guardar y continuar"}).click();
    await page.getByText("No se pudo guardar el perfil. Intenta de nuevo.").waitFor();
    assert.equal(await page.inputValue("#nx-bienvenida-nombre"),"  Invitada Móvil  ");
    assert.equal(profile.bienvenida,false);
    failProfile=false;
    await page.getByRole("button",{name:"Guardar y continuar"}).click();
    await page.locator("#nx-bienvenida").waitFor({state:"hidden"});
    await page.locator("#v-inicio").waitFor();
    assert.deepEqual(mutations,["bienvenida","bienvenida"]);
    assert.equal(profile.nombre,"Invitada Móvil");
    assert.equal(profile.privado,true);
    assert.equal(profile.equipo_fav,undefined);
    assert.equal(profile.experiencia_visual,undefined);

    const edit=async()=>{
      await page.locator('[data-v2="perfil"]').click();
      await page.locator("#pf-config-abrir").click();
      await page.getByRole("button",{name:"Nombre y privacidad"}).click();
    };
    await edit();
    failTeam=true;
    await page.fill("#nx-bienvenida-busqueda","Guadalajara");
    await page.getByRole("button",{name:"Buscar equipo"}).click();
    await page.selectOption("#nx-bienvenida-equipo",favorite.k);
    await page.selectOption("#nx-bienvenida-experiencia","obsidian");
    await page.getByRole("button",{name:"Guardar y continuar"}).click();
    await page.locator("#v-inicio").waitFor();
    await page.locator("#status").getByText(/Perfil guardado\. Quedó pendiente guardar el equipo favorito/).waitFor();
    assert.equal(profile.equipo_fav,undefined);
    assert.equal(profile.experiencia_visual.experiencia,"obsidian");

    failTeam=false;
    await edit();
    await page.fill("#nx-bienvenida-busqueda","Guadalajara");
    await page.getByRole("button",{name:"Buscar equipo"}).click();
    await page.selectOption("#nx-bienvenida-equipo",favorite.k);
    await page.getByRole("button",{name:"Guardar y continuar"}).click();
    await page.locator("#v-inicio").waitFor();
    await page.reload();
    await page.locator("#v-inicio").waitFor();
    assert.equal(await page.locator("#nx-bienvenida").isHidden(),true);
    await edit();
    assert.equal(await page.inputValue("#nx-bienvenida-nombre"),"Invitada Móvil");
    assert.equal(await page.inputValue("#nx-bienvenida-equipo"),favorite.k);
    assert.equal(await page.inputValue("#nx-bienvenida-experiencia"),"obsidian");
    await page.locator("#nx-bienvenida-cerrar").click();
    assert.equal(await page.getByRole("button",{name:"Bitácora",exact:true}).isDisabled(),true);
    await page.locator('[data-v2="hoy"]').click();
    await page.locator("#v-hoy").waitFor();
    journalEnabled=true;
    await page.reload();
    await page.locator('[data-v2="resultados"]').click();
    await page.locator("#bp-panel").waitFor();
    await page.getByText("Aún no hay registros en esta lista.").waitFor();
    assert.equal(await page.locator("#normal-historico").isHidden(),true);
    assert.equal(await page.locator("#v-reg").isHidden(),true);
    networkEnabled=true;
    await page.reload();
    await page.locator('[data-v2="comunidad"]').click();
    await page.getByText("Todavía no hay publicaciones en esta lista.").waitFor();
    assert.equal(await page.locator("#feed").isHidden(),true);
    await page.locator("#nx-posts-foto").setInputFiles(fileURLToPath(new URL("./visual/foto-prueba.jpg",import.meta.url)));
    await page.fill("#nx-posts-texto","Foto de prueba");
    await page.locator("#nx-posts-enviar").click();
    await page.getByText("Foto de prueba",{exact:true}).waitFor();
    assert.match(posted.foto,/^data:image\/jpeg;base64,/);
  } finally {await context.close();}
});

test("el invitador puede generar un enlace con el alta cerrada y ver su registro administrativo", async () => {
  const context=await browser.newContext({...devices["Pixel 7"],serviceWorkers:"block"});
  const page=await context.newPage();
  try {
    const audit=[];
    await page.route("**/api/web",route=>{
      const {op,datos}=route.request().postDataJSON();
      if (op==="nexo_config") return route.fulfill({json:{
        correo:true,disponible:true,solo_consulta:true,beta_admin_invitaciones:true,
      }});
      if (op==="invitaciones" && datos.accion==="crear") {
        audit.push({objetivo:"530dfdf7-3fd0-4436-9edf-699549cd7d18",accion:"crear",fecha:new Date().toISOString()});
        return route.fulfill({json:{codigo:"C".repeat(32)}});
      }
      if (op==="invitaciones" && datos.accion==="administracion") {
        return route.fulfill({json:{invitaciones:[],cuentas:[],auditoria:audit}});
      }
      return route.continue();
    });
    await page.goto(url);
    await page.locator("html[data-beta-invitaciones-admin]").waitFor({state:"attached",timeout:5000});
    await page.fill("#l-user","fixture@example.test");
    await page.fill("#l-pass","prueba123");
    await page.click("#l-btn");
    await page.click('[data-v2="perfil"]');
    await page.click("#pf-config-abrir");
    await page.locator("#nx-abre-invitaciones").click({timeout:5000});
    await page.fill("#nx-invitaciones-correo","piloto@example.test");
    await page.locator("#nx-invitaciones-form [type=submit]").click();
    await page.getByRole("button",{name:"Copiar enlace de invitación"}).waitFor();
    assert.equal(await page.locator("#nx-invitaciones-codigo").textContent(),url+"/#invita="+"C".repeat(32));
    await page.getByText(/Invitación creada · /).waitFor();
    assert.equal(await page.locator("#reg-det").isHidden(),true);
  } finally {await context.close();}
});

test("las experiencias se aplican al instante, se restauran y conservan efectos por dispositivo", async () => {
  const contexts = [];
  let selection = null;
  const history = { estilo:"libreta", preset:"editorial", modo:"claro", acento:"#2156E0" };
  async function device(width, stored) {
    const context = await browser.newContext({ ...devices["Pixel 7"], viewport:{ width, height:844 } });
    contexts.push(context);
    if (stored) await context.addInitScript(value => {
      if (!localStorage.getItem("nexo-experiencia")) localStorage.setItem("nexo-experiencia", JSON.stringify(value));
    }, stored);
    await context.route("**/*", route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.route("**/api/web", async route => {
      const { op, datos } = route.request().postDataJSON();
      if (op === "nexo_config") return route.fulfill({ json:{ correo:true, disponible:true, solo_consulta:true } });
      if (op === "perfil") return route.fulfill({ json:{ nombre:"Luis de prueba", tema:history,
        capacidades_personales:["tema"], experiencia_sincronizable:true, experiencia_visual:selection } });
      if (op === "experiencia") {
        selection = datos.experiencia;
        return route.fulfill({ json:{ experiencia_visual:selection } });
      }
      return route.continue();
    });
    await page.goto(url);
    await page.locator("#l-user[type=email]").waitFor();
    await page.fill("#l-user", "fixture@example.test");
    await page.fill("#l-pass", "prueba123");
    await page.click("#l-btn");
    await page.click('[data-v2="perfil"]');
    await page.click("#pf-config-abrir");
    await page.locator('#v-configuracion a[href="#diseno"]').click();
    await page.locator("#ds-direcciones").waitFor();
    return page;
  }
  try {
    const old = { v:1, experiencia:"propia", origen:"usuario", nivel:"ligero", ambiente:"sutil" };
    const mobile = await device(320,old);
    assert.equal(await mobile.locator("html").getAttribute("data-estilo"), "libreta");
    const wyb = id => mobile.locator(`#ds-direcciones [data-direccion="${id}"]`);
    for (const id of ["obsidian","nexo-editorial","atmosphere","liquid"]) {
      await wyb(id).click();
      assert.equal(await mobile.locator("html").getAttribute("data-experiencia"), id);
      assert.equal(await wyb(id).getAttribute("aria-pressed"), "true");
      assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    }
    await mobile.click("#ds-experiencia-restaurar");
    assert.equal(await mobile.locator("html").getAttribute("data-experiencia"), "atmosphere");
    await wyb("obsidian").click();
    await mobile.locator('#ds-experiencia-estado:text("Guardado en tu cuenta.")').waitFor();
    assert.equal(selection.nivel, null);
    assert.equal(selection.experiencia, "obsidian");
    assert.equal(await mobile.locator("html").getAttribute("data-fx"), "ligero");
    const second = await device(430, { v:2, experiencia:"propia", origen:"auto", nivel:"equilibrado" });
    assert.equal(await second.locator("html").getAttribute("data-experiencia"), "obsidian");
    assert.equal(await second.locator("html").getAttribute("data-fx"), "equilibrado");
    await mobile.check("#ds-sincronizar-efectos");
    await mobile.locator('#ds-experiencia-estado:text("Guardado en tu cuenta.")').waitFor();
    assert.equal(selection.nivel, "ligero");
    await second.reload();
    await second.waitForFunction(() => document.documentElement.dataset.fx === "ligero");
    assert.equal(await mobile.evaluate(() => JSON.parse(localStorage.getItem("mi-tema")).preset), "editorial");
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});

test("una preferencia Liquid v1 conserva sus interruptores personalizados", () => {
  const local = normalizarExperiencia({ v:1, experiencia:"liquid", origen:"usuario", nivel:"completo",
    fx:{ desenfoque:false }, ambiente:"inmersiva" });
  assert.equal(local.v,2);
  assert.equal(local.nivel,"medida");
  assert.equal(local.fx.desenfoque,false);
  assert.equal(local.ambiente,"inmersiva");
  assert.equal(local.sincronizarEfectos,null);
});
