import { migrationRpc } from "./migration-v1.js";
import { config, personalPreviewAuthorized } from "./runtime.js";

const modes = {
  social_personas: ["buscar","seguidores","seguidos","solicitudes","bloqueados"],
  social_seguimiento: ["seguir","dejar"],
  social_responder: ["aceptar","rechazar"],
  social_bloqueo: ["bloquear","desbloquear"],
  social_guardado: ["guardar","quitar"],
  social_moderacion: ["pendiente","resuelto"],
  social_moderar: ["descartado","ocultado","restaurado"],
};
const withoutMode = new Set(["social_perfil_leer","social_perfil_guardar","social_reporte"]);
const withoutId = new Set(["social_personas","social_perfil_guardar","social_moderacion"]);
export const socialId = value => typeof value === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
export const socialEnabled = req => config("NEXO_FASE5_SOCIAL") === "1"
  && config("NEXO_FASE5_PUBLICACIONES") === "1" && personalPreviewAuthorized(req);
export const isSocialOperation = op => Object.hasOwn(modes, op) || withoutMode.has(op);

function socialInput(op, data = {}) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const { id, modo, tipo, motivo, detalle, consulta, despues, privado, descubrible } = data;
  const targetRequired = !withoutId.has(op) && op !== "social_perfil_leer";
  if ((targetRequired || id != null) && !socialId(id)) return null;
  if (Object.hasOwn(modes, op) && !modes[op].includes(modo)) return null;
  if (op === "social_perfil_guardar") {
    if (typeof consulta !== "string" || !/^[a-z0-9_]{3,24}$/.test(consulta)
        || typeof privado !== "boolean" || typeof descubrible !== "boolean") return null;
    return { consulta, privado, descubrible };
  }
  if (op === "social_personas") {
    if (modo === "buscar" && (typeof consulta !== "string" || !/^[a-z0-9_]{2,24}$/.test(consulta))) return null;
    if (despues != null && (typeof despues !== "string" || !/^[a-z0-9_]{3,24}$/.test(despues))) return null;
    return { modo, consulta:modo === "buscar" ? consulta : undefined, despues };
  }
  if (op === "social_reporte") {
    if (!["perfil","publicacion","comentario"].includes(tipo) || !["acoso","spam","contenido","otro"].includes(motivo)
        || (detalle != null && (typeof detalle !== "string" || Array.from(detalle).length > 500))) return null;
    return { id, tipo, motivo, detalle:detalle?.trim() };
  }
  return { id, modo };
}

export async function socialOperation(req, res, op, data, token) {
  if (!socialEnabled(req)) return res.status(409).json({ error:"Las funciones sociales aún no están habilitadas." });
  const input = socialInput(op, data);
  if (!input) {
    const error = op === "social_perfil_guardar"
      && (typeof data?.consulta !== "string" || !/^[a-z0-9_]{3,24}$/.test(data.consulta))
      ? "El nombre de usuario debe tener de 3 a 24 letras minúsculas sin acentos, números o guiones bajos."
      : "Revisa los datos de la solicitud.";
    return res.status(400).json({ error });
  }
  try {
    const result = await migrationRpc("nexo_fase5_social", op, { ...input, token });
    if (result === null) return res.status(404).json({ error:"Este perfil no está disponible." });
    if (result?.conflicto) {
      const error = op === "social_perfil_guardar" ? "Ese nombre de usuario ya está ocupado." : "Esta solicitud cambió o ya fue procesada.";
      return res.status(409).json({ error });
    }
    if (result?.limite) return res.status(429).json({ error:"Has alcanzado el límite. Inténtalo más tarde." });
    return res.status(200).json(result);
  } catch (error) {
    if ([401,403].includes(error.status)) return res.status(403).json({ error:"Esta acción no está disponible para tu cuenta." });
    if (error.status === 400) return res.status(400).json({ error:"La solicitud no es válida." });
    return res.status(503).json({ error:"Nexo Social no está disponible en este momento." });
  }
}
