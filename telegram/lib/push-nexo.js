import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { waitUntil } from "@vercel/functions";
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
  const { accion, id, tipos, zona, desde, hasta, endpoint, keys, huella, demora } = body || {};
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
  if (accion === "diagnostico" || accion === "programar") {
    const valid = typeof huella === "string" && /^[a-f0-9]{64}$/.test(huella);
    if (accion === "diagnostico") return { id, huella:valid ? huella : null };
    return valid && [0,30].includes(demora) ? { id, huella, demora } : null;
  }
  if (["baja","prueba","destino"].includes(accion)) return { id };
  const nombre = typeof body.nombre === "string" ? body.nombre.trim() : "";
  if (accion === "alta" && nombre && Array.from(nombre).length <= 40 && supportedPushEndpoint(endpoint) && pushKeysValid(keys)) {
    return { id, nombre, endpoint, p256dh:keys.p256dh, auth:keys.auth };
  }
  return null;
}

export async function nexoPushOperation(req, res, body, token, {guest=false}={}) {
  if (!nexoPushEnabled(req)) return res.status(409).json({ error:"Web Push aún no está habilitado." });
  const data = dataFor(body);
  if (!data) return res.status(400).json({ error:"Revisa el dispositivo y las preferencias." });
  if (guest && data.tipos?.some(type=>!pushTypes.includes(type))) {
    return res.status(400).json({ error:"Solo puedes seleccionar avisos sociales." });
  }
  if (["prueba","programar"].includes(body.accion) && !workerConfigured()) return res.status(409).json({ error:"El envío de pruebas aún no está habilitado." });
  try {
    if (body.accion === "diagnostico" || body.accion === "programar") {
      const diagnostic = await pushDiagnostics(body.accion === "diagnostico" ? "estado" : "programar", { ...data, token });
      if (body.accion === "diagnostico") return res.status(200).json(diagnostic);
      if (diagnostic.limite) return res.status(429).json({ error:"Espera dos minutos entre pruebas." });
      if (diagnostic.silencio) return res.status(409).json({ error:"Estás en tu horario de silencio. Haz la prueba cuando termine." });
      if (diagnostic.sin_suscripcion) return res.status(409).json({ error:"La suscripción cambió. Registra de nuevo este dispositivo." });
      if (data.demora === 0) {
        await processQueue("prueba", { prueba:diagnostic.id }).catch(reportDeferredRetry);
        return res.status(202).json(await pushDiagnostics("estado", { ...data, token }));
      }
      const untilDue = Math.max(0, Date.parse(diagnostic.programada) - Date.now()) + 200;
      waitUntil(delay(untilDue).then(() => processQueue("prueba", { prueba:diagnostic.id })).catch(reportDeferredRetry));
      return res.status(202).json(diagnostic);
    }
    const enhanced = !guest && eventProducersEnabled() && ["estado","preferencias","destino"].includes(body.accion);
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

function pushDiagnostics(action, data) {
  return migrationRpc("nexo_fase8_push_diagnostico", action, data);
}

function reportDeferredRetry() {
  console.warn("Web Push: la cola conservará la prueba para el siguiente ciclo.");
}

export function notificationPayload(item) {
  if (item.tipo === "prueba") {
    const id = item.llave?.split(":")[1];
    const test = socialId(id) ? { prueba:id } : {};
    return { t:"Nexo", b:"Notificación de prueba.", u:"/#avisos", tag:"nexo-prueba", ...test };
  }
  if (!(pushTypes.includes(item.tipo) || eventTypes.includes(item.tipo)) || !socialId(item.aviso)) return null;
  return { t:"Nexo", b:"Tienes un aviso nuevo. Abre Nexo para verlo.",
    u:"/?push=" + item.aviso + "#inicio", tag:"nexo-" + item.aviso };
}

export async function deliverPush(item, send = webpush.sendNotification.bind(webpush)) {
  const payload = notificationPayload(item);
  const keys = { p256dh:item.p256dh, auth:item.auth };
  if (!payload || !supportedPushEndpoint(item.endpoint) || !pushKeysValid(keys)) return { estado:"descartar", http:null };
  try {
    const result = await send({ endpoint:item.endpoint, keys }, JSON.stringify(payload), {
      TTL:item.tipo === "prueba" ? 120 : 600, urgency:item.tipo === "prueba" ? "high" : "normal",
      timeout:4000, topic:createHash("sha256").update(item.llave).digest("base64url").slice(0,32),
      vapidDetails:{ publicKey:publicKey(), privateKey:privateKey(), subject:"https://" + BETA_HOST },
    });
    const http = result?.statusCode;
    return http >= 200 && http < 300 ? { estado:"enviado", http } : { estado:"reintentar", http:null };
  } catch (error) {
    const http = Number.isInteger(error.statusCode) ? error.statusCode : null;
    if ([404,410].includes(http)) return { estado:"expirado", http };
    if (!http || http === 429 || http >= 500) return { estado:"reintentar", http };
    return { estado:"descartar", http };
  }
}

async function processQueue(action, data) {
  const batch = await migrationRpc("nexo_fase8_push_job", action, data);
  if (action === "lote" && eventProducersEnabled()) {
    try { batch.push(...await migrationRpc("nexo_fase8_push_eventos_job","lote")); }
    catch { console.warn("Web Push: cola de eventos adicionales no disponible."); }
  }
  return drainBatch(batch,deliverPush,receipt=>migrationRpc("nexo_fase8_push_job","confirma",receipt));
}

export async function drainBatch(batch, deliver, confirm) {
  let incomplete = false;
  for (let i=0; i<batch.length; i+=5) {
    const results = await Promise.allSettled(batch.slice(i,i+5).map(async item => {
      const result = await deliver(item);
      const { despacho, dispositivo, llave, endpoint } = item;
      await confirm({ despacho, dispositivo, llave, endpoint, ...result });
    }));
    if (results.some(r=>r.status==="rejected")) incomplete = true;
  }
  if (incomplete) throw new Error("Hay envíos sin confirmar.");
  return batch.length;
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
    const [procesadas] = await Promise.all([processQueue("lote"),collected]);
    return res.status(200).json({ procesadas });
  } catch {
    return res.status(503).json({ error:"No se pudo procesar el lote de Web Push." });
  }
}
