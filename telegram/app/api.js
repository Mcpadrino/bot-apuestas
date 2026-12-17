const READ_OPERATIONS = new Set(["todas", "movimientos", "feed", "avatares", "perfil", "perfil_ver", "yo"]);
const pending = new Map();
export function resetPendingReads() { pending.clear(); }

export async function webRequest(op, { token, datos, ...fields } = {}) {
  const body = JSON.stringify({ op, token, datos, ...fields });
  const existing = pending.get(body);
  if (existing) return existing;
  const request = send(body);
  if (READ_OPERATIONS.has(op)) pending.set(body, request);
  try {
    return await request;
  } finally {
    if (pending.get(body) === request) pending.delete(body);
  }
}

async function send(body) {
  let response;
  try {
    response = await fetch("/api/web", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
  } catch {
    throw new Error(navigator.onLine === false
      ? "Estás sin conexión. Revisa tu internet e inténtalo de nuevo."
      : "Se interrumpió la conexión. Actualiza para comprobar si se guardaron tus cambios.");
  }
  const data = await response.json().catch(() => {
    if (response.ok) throw new Error("Respuesta incompleta. Actualiza antes de volver a guardar.");
    return null;
  });
  if (!response.ok) {
    const error = new Error(data?.error || "No se pudo completar la solicitud.");
    error.status = response.status;
    throw error;
  }
  return data;
}

// Only public sources are cached here. Authenticated responses never enter this cache.
const publicData = new Map();
export async function sportsData(url, ttl) {
  let entry = publicData.get(url);
  if (entry?.pending) return entry.pending;
  if (entry && Date.now() < entry.expires) return entry.data;
  if (publicData.size >= 32) publicData.delete(publicData.keys().next().value);
  entry = {};
  entry.pending = (async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error("No se pudo consultar la fuente deportiva.");
    const data = await response.json();
    entry.data = data;
    entry.expires = Date.now() + ttl;
    return data;
  })();
  publicData.set(url, entry);
  try {
    return await entry.pending;
  } finally {
    delete entry.pending;
    if (!entry.expires && publicData.get(url) === entry) publicData.delete(url);
  }
}
