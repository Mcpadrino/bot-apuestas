import { createHash } from "node:crypto";
import webpush from "web-push";
import { migrationRpc } from "./migration-v1.js";
import { pushKeysValid, supportedPushEndpoint } from "./push-destinations.js";
import { collectFavoriteTeamEvents, eventProducersEnabled, eventTypes } from "./push-eventos.js";
import { BETA_BRANCH, BETA_HOST, config, migrationPreviewAuthorized, secretMatches } from "./runtime.js";
import { socialId } from "./social.js";

export const pushTypes = ["comentario","respuesta","seguidor","solicitud","seguimiento_aceptado"];
const publicKey = () => config("NEXO_FASE8_PUSH_PUBLIC");
const privateKey = () => config("NEXO_FASE8_PUSH_PRIVATE");

export function nexoPushEnabled(req) {
  return config("VERCEL_GIT_COMMIT_REF") === BETA_BRANCH && config("NEXO_FASE8_PUSH") === "1"
    && /^[A-Za-z0-9_-]{87}$/.test(publicKey()) && /^[A-Za-z0-9_-]{43}$/.test(privateKey())
    && migrationPreviewAuthorized(req);
}

function workerConfigured() {
  return config("NEXO_FASE8_PUSH_JOB").length >= 32 && config("NEXO_FASE8_PUSH_ENVIO") === "1";
}

function dataFor(body) {
  const { accion, id, tipos, zona, desde, hasta, endpoint, keys } = body || {};
  if (accion === "estado") return {};
  if (accion === "preferencias") {
    const allowed = eventProducersEnabled() ? [...pushTypes, ...eventTypes] : pushTypes;
    if (!Array.isArray(tipos) || tipos.length > allowed.length || tipos.some(t => !allowed.includes(t))) return null;
    if (typeof zona !== "string" || zona.length > 64) return null;
    try { new Intl.DateTimeFormat("es", { timeZone:zona }); } catch { return null; }
    const minutes = n => Number.isInteger(n) && n >= 0 && n < 1440;
    if (!(desde === null && hasta === null) && !(minutes(desde) && minutes(hasta) && desde !== hasta)) return null;
    return { tipos:[...new Set(tipos)], zona, desde, hasta };
  }
  if (!socialId(id)) return null;
  if (["baja","prueba","destino"].includes(accion)) return { id };
  const nombre = typeof body.nombre === "string" ? body.nombre.trim() : "";
  if (accion === "alta" && nombre && Array.from(nombre).length <= 40 && supportedPushEndpoint(endpoint) && pushKeysValid(keys)) {
    return { id, nombre, endpoint, p256dh:keys.p256dh, auth:keys.auth };
  }
  return null;
}

export async function nexoPushOperation(req, res, body, token) {
  if (!nexoPushEnabled(req)) return res.status(409).json({ error:"Web Push aún no está habilitado." });
  const data = dataFor(body);
  if (!data) return res.status(400).json({ error:"Revisa el dispositivo y las preferencias." });
  if (body.accion === "prueba" && !workerConfigured()) return res.status(409).json({ error:"El envío de pruebas aún no está habilitado." });
  try {
    const enhanced = eventProducersEnabled() && ["estado","preferencias","destino"].includes(body.accion);
    const result = await migrationRpc(enhanced ? "nexo_fase8_push_eventos_usuario" : "nexo_fase8_push",body.accion,{ ...data, token });
    if (!result) return res.status(404).json({ error:"El dispositivo o aviso ya no está disponible." });
    if (result.limite) return res.status(429).json({ error:"Hay demasiados dispositivos o pruebas recientes." });
    if (result.conflicto) return res.status(409).json({ error:"Este navegador ya está asociado a otra cuenta. Desactívalo desde esa cuenta." });
    if (body.accion === "estado") return res.status(200).json({ ...result, llave:publicKey(), envio:workerConfigured() });
    return res.status(200).json(result);
  } catch (error) {
    if ([401,403].includes(error.status)) return res.status(403).json({ error:"Tu cuenta no tiene acceso a Web Push." });
    if (error.status === 400) return res.status(400).json({ error:"Los datos de Web Push no son válidos." });
    return res.status(503).json({ error:"Web Push no está disponible en este momento." });
  }
}

export function notificationPayload(item) {
  if (item.tipo === "prueba") return { t:"Nexo", b:"La prueba de notificaciones llegó.", u:"/#avisos", tag:"nexo-prueba" };
  if (!(pushTypes.includes(item.tipo) || eventTypes.includes(item.tipo)) || !socialId(item.aviso)) return null;
  return { t:"Nexo", b:"Tienes un aviso nuevo. Abre Nexo para verlo.",
    u:"/?push=" + item.aviso + "#inicio", tag:"nexo-" + item.aviso };
}

export async function deliverPush(item, send = webpush.sendNotification.bind(webpush)) {
  const payload = notificationPayload(item);
  const keys = { p256dh:item.p256dh, auth:item.auth };
  if (!payload || !supportedPushEndpoint(item.endpoint) || !pushKeysValid(keys)) return "descartar";
  try {
    await send({ endpoint:item.endpoint, keys }, JSON.stringify(payload), {
      TTL:600, timeout:4000, topic:createHash("sha256").update(item.llave).digest("base64url").slice(0,32),
      vapidDetails:{ publicKey:publicKey(), privateKey:privateKey(), subject:"https://" + BETA_HOST },
    });
    return "enviado";
  } catch (error) {
    if ([404,410].includes(error.statusCode)) return "expirado";
    if (!error.statusCode || error.statusCode === 429 || error.statusCode >= 500) return "reintentar";
    return "descartar";
  }
}

export async function dispatchNexoPush(req, res) {
  if (!nexoPushEnabled(req) || !workerConfigured()) return res.status(503).json({ error:"Envío Web Push deshabilitado." });
  if (!secretMatches(req.headers["x-nexo-push-job"],config("NEXO_FASE8_PUSH_JOB"))) {
    return res.status(401).json({ error:"No autorizado." });
  }
  try {
    const collected = eventProducersEnabled() ? collectFavoriteTeamEvents().catch(() => {
      console.warn("Web Push: consulta de fuentes no disponible.");
    }) : Promise.resolve();
    const batch = await migrationRpc("nexo_fase8_push_job","lote");
    if (eventProducersEnabled()) {
      try { batch.push(...await migrationRpc("nexo_fase8_push_eventos_job","lote")); }
      catch { console.warn("Web Push: cola de eventos adicionales no disponible."); }
    }
    for (let i=0; i<batch.length; i+=5) {
      await Promise.all(batch.slice(i,i+5).map(async item => {
        const estado = await deliverPush(item);
        const { despacho, dispositivo, llave, endpoint } = item;
        await migrationRpc("nexo_fase8_push_job","confirma",{ despacho, dispositivo, llave, endpoint, estado });
      }));
    }
    await collected;
    return res.status(200).json({ procesadas:batch.length });
  } catch {
    return res.status(503).json({ error:"No se pudo procesar el lote de Web Push." });
  }
}
