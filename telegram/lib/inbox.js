import { migrationRpc } from "./migration-v1.js";
import { config, personalPreviewAuthorized } from "./runtime.js";
import { socialId } from "./social.js";

const actions = new Set(["bandeja", "bandeja_n", "bandeja_leer", "bandeja_leer_todo"]);

export function useNexoInbox(req, action) {
  return actions.has(action) && config("NEXO_FASE5_AVISOS") === "1" && personalPreviewAuthorized(req);
}

export async function inboxOperation(res, action, data, token) {
  const suppliedId = data?.id;
  let id;
  if (action === "bandeja_leer") {
    id = Number.isSafeInteger(suppliedId) ? String(suppliedId) : suppliedId;
    const social = typeof id === "string" && id.startsWith("social:") && socialId(id.slice(7));
    if (!social && (typeof id !== "string" || !/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n)) {
      return res.status(400).json({ error: "Selecciona un aviso válido." });
    }
  }
  try {
    return res.status(200).json(await migrationRpc("nexo_fase5_avisos", action, { token, id }));
  } catch (error) {
    if ([401, 403].includes(error.status)) return res.status(403).json({ error: "Esta cuenta no tiene permiso para marcar esos avisos." });
    return res.status(503).json({ error: "Los avisos no están disponibles en este momento." });
  }
}
