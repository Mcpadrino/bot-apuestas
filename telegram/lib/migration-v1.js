import { config, migrationMode } from "./runtime.js";

const READS = new Set([
  "todas", "movimientos", "feed", "perfil", "avatares", "perfil_ver",
  "senales", "lineas", "guru", "archivo", "analisis", "conviene", "checar", "yo", "avisos_get",
  "bandeja", "bandeja_n", "terminos", "push_mis",
]);

export function isMigrationRead(op) {
  return READS.has(op);
}

export async function migrationRpc(fn, action, data = {}) {
  if (!migrationMode()) throw new Error("La consulta requiere modo de transición.");
  const key = config("NEXO_V1_SERVICE_KEY");
  const headers = { apikey: key, "content-type": "application/json" };
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  const response = await fetch(config("SUPABASE_URL") + "/rest/v1/rpc/" + fn, {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers,
    body: JSON.stringify({ p_accion: action, p_datos: data, p_respaldo: config("NEXO_V1_BACKUP_SHA") }),
  });
  if (!response.ok) throw Object.assign(new Error("La consulta histórica no está habilitada."), { status: response.status });
  return response.json();
}

export function migrationIdentity(action, data) {
  return migrationRpc("nexo_v1_identidad", action, data);
}

export function migrationCommunity(action, data) {
  return migrationRpc("nexo_v1_comunidad", action, data);
}

export function findMigrationSession(token) {
  return token ? migrationIdentity("resolver", { token }) : null;
}
