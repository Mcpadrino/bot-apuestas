import { migrationRpc } from "./migration-v1.js";
import { attachReactions } from "./interacciones.js";
import { config, personalPreviewAuthorized } from "./runtime.js";
import { socialEnabled, socialId } from "./social.js";
import { normalizeCommunityImage } from "./profile-image.js";

const feed = "publicaciones_nexo";
const create = "publicar_permanente";
const edit = "editar_publicacion";
const archive = "archivar_publicacion";
const actions = new Set([feed, create, edit, archive]);
const comments = "comentarios_nexo";
const commentActions = new Set([comments, "comentar", "archivar_comentario"]);
const uuid = value => typeof value === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const date = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/.test(value)
  && !Number.isNaN(Date.parse(value));
const object = value => value && typeof value === "object" && !Array.isArray(value);

export const isPermanentPostOperation = action => actions.has(action) || commentActions.has(action);
export const permanentPostsEnabled = req => config("NEXO_FASE5_PUBLICACIONES") === "1" && personalPreviewAuthorized(req);
const commentsEnabled = req => permanentPostsEnabled(req) && config("NEXO_FASE5_COMENTARIOS") === "1";

function readCursor(cursor) {
  if (cursor == null) return {};
  return object(cursor) && uuid(cursor.id) && date(cursor.creada) ? { cursor:{ id:cursor.id, creada:cursor.creada } } : null;
}

function cleanLink(value) {
  if (typeof value !== "string" || value.length > 500 || /[\s\\]/u.test(value) || !/^https:\/\/[^/]/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && url.href.length <= 500 ? url.href : null;
  } catch { return null; }
}

function postData(action, data = {}, social = false) {
  if (!object(data)) return null;
  if (action === feed) {
    const pagination = readCursor(data.cursor);
    if (!pagination) return null;
    if (!social || data.modo == null) return pagination;
    const { modo, perfil } = data;
    if (!["cronologico","seguidos","guardados","perfil"].includes(modo) || (modo === "perfil" && !socialId(perfil))) return null;
    return { ...pagination, modo, perfil:modo === "perfil" ? perfil : undefined };
  }
  const { id, version, texto, enlace, visibilidad } = data;
  if (!uuid(id)) return null;
  if (action !== create && (!Number.isInteger(version) || version < 1 || version > 999999999)) return null;
  if (action === archive) return { id, version };
  if (typeof texto !== "string" || Array.from(texto).length > 1000 || !["comunidad", "privada"].includes(visibilidad)) return null;
  const link = enlace == null || enlace === "" ? null : cleanLink(enlace);
  if ((!link && !texto.trim() && !data.foto && action===create) || (enlace != null && enlace !== "" && !link)) return null;
  return { id, version:action === edit ? version : undefined, texto:texto.trim(), enlace:link, visibilidad };
}

function commentData(action, data) {
  if (!object(data)) return null;
  const { publicacion, padre, id, texto } = data;
  if (!uuid(publicacion) || (padre != null && !uuid(padre))) return null;
  const thread = { publicacion, padre:padre ?? null };
  if (action === comments) {
    const pagination = readCursor(data.cursor);
    return pagination && { ...thread, ...pagination };
  }
  if (!uuid(id)) return null;
  if (action === "archivar_comentario") return { ...thread, id };
  if (typeof texto !== "string" || !texto.trim() || Array.from(texto).length > 500) return null;
  return { ...thread, id, texto:texto.trim() };
}

export async function permanentPostOperation(req, res, action, data, token) {
  if (!permanentPostsEnabled(req)) return res.status(409).json({ error:"Las publicaciones permanentes aún no están habilitadas." });
  const isComment = commentActions.has(action);
  if (isComment && !commentsEnabled(req)) return res.status(409).json({ error:"Los comentarios aún no están habilitados." });
  const change = isComment ? commentData(action, data) : postData(action, data, socialEnabled(req));
  if (!change) return res.status(400).json({ error:"Revisa los datos de la publicación." });
  try {
    if (!isComment && [create,edit].includes(action) && Object.hasOwn(data,"foto")) {
      if (config("NEXO_FASE8_SOCIAL_INVITADOS")!=="1" || !socialEnabled(req)) {
        return res.status(409).json({error:"Las fotos de Comunidad aún no están habilitadas."});
      }
      try {change.foto=data.foto===null ? null : await normalizeCommunityImage(data.foto);}
      catch {return res.status(400).json({error:"La foto es inválida o demasiado pesada."});}
    }
    const fn = isComment ? "nexo_fase5_comentarios" : "nexo_fase5_publicaciones";
    const result = await migrationRpc(fn, action, { ...change, token });
    if (result?.conflicto) return res.status(409).json({ error:"La publicación cambió o ya no está disponible. Actualiza la lista." });
    if (result?.limite) return res.status(429).json({ error:"Espera un minuto antes de volver a publicar." });
    if (action === feed && commentsEnabled(req)) result.comentarios = true;
    if (action === feed) await attachReactions(req, result, token);
    return res.status(200).json(result);
  } catch (error) {
    if ([401, 403].includes(error.status)) return res.status(403).json({ error:"No tienes permiso para esa acción." });
    if (error.status === 400) return res.status(400).json({ error:"Los datos de la publicación no son válidos." });
    return res.status(503).json({ error:"Las publicaciones permanentes no están disponibles en este momento." });
  }
}
