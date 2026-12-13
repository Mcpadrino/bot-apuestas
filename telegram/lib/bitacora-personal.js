import { migrationRpc } from "./migration-v1.js";
import { BETA_BRANCH, config, migrationPreviewAuthorized } from "./runtime.js";

const operations = new Set(["listar","crear","movimiento","editar","resultado","archivar"]);
const uuid = value => typeof value === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const decimal = (value, min, max, digits) => typeof value === "number" && value >= min && value <= max
  && Number(value.toFixed(digits)) === value;
const date = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && value >= "1900-01-01" && value <= "2200-01-01";

export function bitacoraEnabled(req) {
  return config("VERCEL_GIT_COMMIT_REF") === BETA_BRANCH && config("NEXO_FASE8_BITACORA") === "1"
    && migrationPreviewAuthorized(req);
}

function input(body) {
  if (!body || !operations.has(body.accion)) return null;
  const { accion, id, version, archivado, cursor, resultado, tipo, fecha, monto, cuota } = body;
  if (accion === "listar") {
    if (typeof archivado !== "boolean" || (cursor != null && (!uuid(cursor.id)
      || typeof cursor.creado !== "string" || cursor.creado.length > 40 || !Number.isFinite(Date.parse(cursor.creado))))) return null;
    return { accion, archivado, cursor:cursor ? { id:cursor.id, creado:cursor.creado } : undefined };
  }
  if (!uuid(id)) return null;
  if (["editar","resultado","archivar"].includes(accion) && (!Number.isInteger(version) || version < 1 || version >= 2147483647)) return null;
  if (accion === "resultado") {
    if (!["pendiente","ganada","perdida","nula"].includes(resultado)) return null;
    return { accion, id, version, resultado };
  }
  if (accion === "archivar") {
    return typeof archivado === "boolean" ? { accion, id, version, archivado } : null;
  }
  const concepto = typeof body.concepto === "string" ? body.concepto.trim() : "";
  if (!concepto || Array.from(concepto).length > 160 || !date(fecha) || !decimal(monto,.01,99999999,2)) return null;
  if (accion === "crear" && cuota == null) return null;
  if (cuota != null && !decimal(cuota,1.001,1000,3)) return null;
  if (accion === "movimiento" && !["deposito","retiro"].includes(tipo)) return null;
  return { accion, id, version, tipo:accion === "movimiento" ? tipo : undefined, fecha, concepto, monto,
    cuota:accion === "movimiento" ? undefined : cuota };
}

export const guestBitacoraEnabled = req => bitacoraEnabled(req) && config("NEXO_FASE8_BITACORA_INVITADOS")==="1";

export async function bitacoraOperation(req, res, body, token, {guest=false}={}) {
  if (guest && !guestBitacoraEnabled(req)) return res.status(403).json({ error:"La Bitácora aún no está habilitada para invitados." });
  if (!bitacoraEnabled(req)) return res.status(409).json({ error:"La Bitácora personal aún no está habilitada." });
  const data = input(body);
  if (!data) return res.status(400).json({ error:"Revisa los campos del registro." });
  const { accion, ...datos } = data;
  try {
    const result = await migrationRpc(guest ? "nexo_beta_bitacora" : "nexo_fase8_bitacora", accion, { ...datos, token });
    if (result === null) return res.status(404).json({ error:"El registro no está disponible." });
    if (result.conflicto) return res.status(409).json({ error:"El registro cambió. Actualiza la lista antes de continuar." });
    return res.status(200).json(result);
  } catch (error) {
    if ([401,403].includes(error.status)) return res.status(403).json({ error:"Tu cuenta no tiene permiso para esta operación." });
    if (error.status === 400) return res.status(400).json({ error:"El registro contiene datos inválidos." });
    return res.status(503).json({ error:"La Bitácora personal no está disponible en este momento." });
  }
}
