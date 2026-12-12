import { migrationRpc } from "./migration-v1.js";
import { config, personalPreviewAuthorized } from "./runtime.js";

const feed = "publicaciones_nexo";
const create = "publicar_permanente";
const edit = "editar_publicacion";
const archive = "archivar_publicacion";
const actions = new Set([feed, create, edit, archive]);
const uuid = value => typeof value === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const date = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/.test(value)
  && !Number.isNaN(Date.parse(value));
const object = value => value && typeof value === "object" && !Array.isArray(value);

export const isPermanentPostOperation = action => actions.has(action);
export const permanentPostsEnabled = req => config("NEXO_FASE5_PUBLICACIONES") === "1" && personalPreviewAuthorized(req);

function cleanLink(value) {
  if (typeof value !== "string" || value.length > 500 || /[\s\\]/u.test(value) || !/^https:\/\/[^/]/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && url.href.length <= 500 ? url.href : null;
  } catch { return null; }
}

function postData(action, data = {}) {
  if (!object(data)) return null;
  if (action === feed) {
    const cursor = data.cursor;
    if (cursor == null) return {};
    return object(cursor) && uuid(cursor.id) && date(cursor.creada) ? { cursor:{ id:cursor.id, creada:cursor.creada } } : null;
  }
  const { id, version, texto, enlace, visibilidad } = data;
  if (!uuid(id)) return null;
  if (action !== create && (!Number.isInteger(version) || version < 1 || version > 999999999)) return null;
  if (action === archive) return { id, version };
  if (typeof texto !== "string" || Array.from(texto).length > 1000 || !["comunidad", "privada"].includes(visibilidad)) return null;
  const link = enlace == null || enlace === "" ? null : cleanLink(enlace);
  if ((!link && !texto.trim()) || (enlace != null && enlace !== "" && !link)) return null;
  return { id, version:action === edit ? version : undefined, texto:texto.trim(), enlace:link, visibilidad };
}

export async function permanentPostOperation(req, res, action, data, token) {
  if (!permanentPostsEnabled(req)) return res.status(409).json({ error:"Las publicaciones permanentes aún no están habilitadas." });
  const change = postData(action, data);
  if (!change) return res.status(400).json({ error:"Revisa los datos de la publicación." });
  try {
    const result = await migrationRpc("nexo_fase5_publicaciones", action, { ...change, token });
    if (result?.conflicto) return res.status(409).json({ error:"La publicación cambió o ya no está disponible. Actualiza la lista." });
    if (result?.limite) return res.status(429).json({ error:"Espera un minuto antes de volver a publicar." });
    return res.status(200).json(result);
  } catch (error) {
    if ([401, 403].includes(error.status)) return res.status(403).json({ error:"No tienes permiso para esa acción." });
    if (error.status === 400) return res.status(400).json({ error:"Los datos de la publicación no son válidos." });
    return res.status(503).json({ error:"Las publicaciones permanentes no están disponibles en este momento." });
  }
}
