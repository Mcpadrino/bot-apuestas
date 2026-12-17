// Service worker mínimo: permite instalar la app. Guarda solo la página e íconos para que abra
// rápido; los datos (/api) siempre van a internet para que nunca veas apuestas viejas.
const CACHE = "nexo-shell-22";
const PRUEBAS_PUSH = "nexo-push-pruebas";
const CLAVE_PRUEBA = "/__nexo_push_prueba";
const pruebaValida = value => typeof value === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

async function guardarPrueba(id, estado) {
  try {
    const cache = await caches.open(PRUEBAS_PUSH);
    const anterior = await cache.match(CLAVE_PRUEBA).then(r => r?.json());
    if (anterior?.id === id && anterior.estado === "abierta" && estado !== "abierta") return;
    await cache.put(CLAVE_PRUEBA,new Response(JSON.stringify({ id, estado, fecha:new Date().toISOString() })));
  } catch {
    // El registro de diagnóstico es secundario a la notificación.
  }
}
const BASICOS = ["/", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png",
  "/app/main.js", "/app/api.js", "/app/session.js", "/app/navigation.js", "/app/post-images.js", "/app/permanent-posts.js", "/app/post-comments.js", "/app/social.js", "/app/bitacora-personal.js", "/app/historias-nexo.js", "/app/push-nexo.js", "/app/invitados.js",
  "/app/home.js", "/app/theme.js", "/app/personal-settings.js", "/app/beta-access.js", "/app/pwa-update.js", "/styles/tokens.css", "/styles/global.css", "/styles/nexo.css", "/styles/liquid.css", "/styles/experiencias.css", "/app/liquid.js", "/app/experiencia.js", "/app/experience-contract.js",
  "/favicon.svg", "/apple-touch-icon.png", "/icon-maskable-192.png", "/icon-maskable-512.png",
  "/fonts/archivo-latin-var.woff2", "/fonts/barlow-condensed-latin-600-normal.woff2",
  "/fonts/barlow-condensed-latin-700-normal.woff2", "/fonts/barlow-condensed-latin-700-italic.woff2"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    try {
      const shell = await caches.open(CACHE);
      await shell.addAll(BASICOS.map(path => new Request(path, { cache: "reload" })));
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && /^nexo-shell-\d+$/.test(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", event => {
  if (event.data?.type === "nexo:activate-update") event.waitUntil(self.skipWaiting());
  if (event.data?.type === "nexo:push-diagnostico" && event.ports[0]) {
    event.waitUntil(caches.open(PRUEBAS_PUSH).then(c => c.match(CLAVE_PRUEBA))
      .then(response => response?.json()).catch(() => null)
      .then(prueba => event.ports[0].postMessage({ version:CACHE, prueba })));
  }
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // 📤 "Compartir" desde otra app (Draftea, Caliente, galería…): guardamos la captura y el link y abrimos la app
  if (e.request.method === "POST" && url.origin === self.location.origin && url.pathname === "/compartir") {
    e.respondWith((async () => {
      try {
        const fd = await e.request.formData(), imgs = fd.getAll("imagen").filter((f) => f && f.size).slice(0, 20);
        const texto = ["title", "text", "url"].map((k) => fd.get(k)).filter(Boolean).join(" ").slice(0, 2000);
        await caches.delete("compartido");
        const c = await caches.open("compartido");
        for (let i = 0; i < imgs.length; i++)
          await c.put("/compartido/img/" + i, new Response(imgs[i], { headers: { "content-type": imgs[i].type || "image/jpeg" } }));
        await c.put("/compartido/meta", new Response(JSON.stringify({ texto, img: imgs.length > 0, n: imgs.length, t: Date.now() })));
      } catch {
        await caches.delete("compartido").catch(()=>{});
        return Response.redirect(new URL("/?compartido=error#comunidad",url),303);
      }
      return Response.redirect(new URL("/?compartido=1#comunidad",url), 303);
    })());
    return;
  }
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const navegacion = e.request.mode === "navigate" && url.pathname === "/";
  if (!navegacion && !BASICOS.includes(url.pathname)) return;
  const key = navegacion ? "/" : url.pathname;
  e.respondWith((async () => {
    const stored = await (await caches.open(CACHE)).match(key);
    return stored || fetch(e.request);
  })());
});

// 🔔 Notificaciones al celular: llegan aunque la app esté cerrada.
// Cada tipo trae su ícono, una tarjeta grande (se ve al desplegarla), botones de acción y su propia vibración.
self.addEventListener("pushsubscriptionchange", event => {
  event.waitUntil(self.clients.matchAll({ type:"window", includeUncontrolled:true }).then(clients => {
    for (const client of clients) client.postMessage({ tipo:"suscripcion" });
  }));
});
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { t: "Nexo", b: e.data ? e.data.text() : "" }; }
  const acc = (Array.isArray(d.acc) ? d.acc : []).slice(0, 2);
  const prueba = pruebaValida(d.prueba) ? d.prueba : null;
  e.waitUntil((async () => {
    try {
      await self.registration.showNotification(d.t || "Nexo", {
        body: d.b || "", icon: d.ic || "/icon-192.png", badge: "/badge-96.png", image: d.img || undefined,
        tag: d.tag || undefined, renotify: !!d.tag, vibrate: d.vib || [60], timestamp: d.ts || Date.now(), lang: "es-MX",
        actions: acc.map((a, i) => ({ action: "a" + i, title: a.t })),
        data: { u: d.u || "/", acc: acc.map((a) => a.u), prueba },
      });
      if (prueba) await guardarPrueba(prueba,"mostrada");
    } catch (error) {
      if (prueba) await guardarPrueba(prueba,"error_alerta");
      throw error;
    }
    const ventanas = await self.clients.matchAll({ type:"window", includeUncontrolled:true });
    ventanas.forEach(v => v.postMessage({ tipo:"aviso" }));
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const dd = e.notification.data || {}, i = /^a(\d)$/.exec(e.action || "");
  let destino = self.location.origin + "/";
  try {
    const candidate = new URL((i && dd.acc && dd.acc[Number(i[1])]) || dd.u || "/", self.location.origin);
    if (candidate.origin === self.location.origin) destino = candidate.href;
  } catch {}
  e.waitUntil((async () => {
    if (pruebaValida(dd.prueba)) await guardarPrueba(dd.prueba,"abierta");
    const vent = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const v of vent) {
      if (new URL(v.url).origin === self.location.origin) {
        // la app ya está abierta: la llevamos a la sección sin recargar
        await v.focus(); v.postMessage({ tipo: "ir", u: destino }); return;
      }
    }
    await self.clients.openWindow(destino);
  })());
});
