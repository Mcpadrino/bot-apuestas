// Retain the existing storage key so V2 sessions survive the frontend update.
const STORAGE_KEY = "bitacora-token";
let current = null;
try { current = localStorage.getItem(STORAGE_KEY); } catch {}

export function sessionToken() {
  return current;
}

export function setSession(token) {
  current = token || null;
  try {
    if (current) {
      const replacingCookie = current === "nexo-cookie" && localStorage.getItem(STORAGE_KEY) === current;
      localStorage.setItem(STORAGE_KEY, current);
      if (replacingCookie) localStorage.setItem("nexo-cambio-sesion",crypto.randomUUID());
    }
    else localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch { return false; }
}

export function watchSession(onChange) {
  window.addEventListener("storage", event => {
    if (event.storageArea !== localStorage) return;
    if (event.key === STORAGE_KEY || event.key === "nexo-cambio-sesion" || event.key === null) onChange();
  });
}
