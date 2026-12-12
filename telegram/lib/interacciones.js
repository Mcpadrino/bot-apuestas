import { migrationRpc } from "./migration-v1.js";
import { BETA_BRANCH, config } from "./runtime.js";
import { socialEnabled, socialId } from "./social.js";

export const interactionsEnabled = req => config("VERCEL_GIT_COMMIT_REF") === BETA_BRANCH
  && config("NEXO_FASE8_INTERACCIONES") === "1" && socialEnabled(req);

export async function attachReactions(req, result, token) {
  if (!interactionsEnabled(req) || !result?.lista?.length) return;
  const ids = result.lista.map(post => post.id);
  try {
    const data = await migrationRpc("nexo_fase8_interacciones","reacciones",{ ids, token });
    for (const post of result.lista) {
      const item = data?.reacciones?.[post.id];
      if (item) post.reaccion = { ...item, habilitada:!post.mio && data.puede_reaccionar };
    }
  } catch {
    // Failure to load optional reactions does not make the original feed unavailable.
  }
}

export async function interactionsOperation(req, res, body, token) {
  if (!interactionsEnabled(req)) return res.status(409).json({ error:"Las nuevas interacciones aún no están habilitadas." });
  const { accion, id, activa, visibilidad } = body || {};
  const texto = typeof body?.texto === "string" ? body.texto.trim() : "";
  let input;
  if (accion === "historias") input = {};
  if (socialId(id)) {
    if (accion === "archivar") input = { id };
    if (accion === "reaccionar" && typeof activa === "boolean") input = { id, activa };
    if (accion === "publicar" && texto && Array.from(texto).length <= 300 && ["privada","seguidores"].includes(visibilidad)) {
      input = { id, texto, visibilidad };
    }
  }
  if (!input) return res.status(400).json({ error:"Revisa los datos de tu interacción." });
  try {
    const result = await migrationRpc("nexo_fase8_interacciones",accion,{ ...input, token });
    if (!result) return res.status(404).json({ error:"El contenido ya no está disponible." });
    if (result.conflicto) return res.status(409).json({ error:"La historia cambió. Actualiza la lista." });
    if (result.limite) return res.status(429).json({ error:"Alcanzaste el límite de historias de las últimas 24 horas." });
    return res.status(200).json(result);
  } catch (error) {
    if ([401,403].includes(error.status)) return res.status(403).json({ error:"Tu cuenta o perfil no tienen permiso para esta interacción." });
    if (error.status === 400) return res.status(400).json({ error:"Los datos de la interacción no son válidos." });
    return res.status(503).json({ error:"No se pudieron cargar las nuevas interacciones." });
  }
}
