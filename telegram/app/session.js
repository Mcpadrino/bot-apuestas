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
    if (current) localStorage.setItem(STORAGE_KEY, current);
    else localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch { return false; }
}
