// Object URLs belong to the current session and are cleared when it changes.
let session = null;
const requests = new Map();

export function resetPostImages(token = null) {
  session = token;
  for (const entry of requests.values()) {
    entry.controller.abort();
    if (entry.url) URL.revokeObjectURL(entry.url);
  }
  requests.clear();
}

export function postImage(id, token, permanent = false) {
  if (!token) return Promise.reject(new Error("Se necesita una sesión."));
  if (session !== token) resetPostImages(token);
  const key = (permanent ? "post=" : "id=") + encodeURIComponent(id);
  if (requests.has(key)) return requests.get(key).promise;
  const entry = { controller: new AbortController() };
  entry.promise = (async () => {
    const response = await fetch("/api/img?" + key, {
      headers: token === "nexo-cookie" ? {} : { Authorization: "Bearer " + token },
      cache: "no-store",
      signal: entry.controller.signal,
    });
    if (!response.ok) throw new Error("No se pudo cargar la foto.");
    const blob = await response.blob();
    entry.controller.signal.throwIfAborted();
    entry.url = URL.createObjectURL(blob);
    return entry.url;
  })();
  requests.set(key, entry);
  entry.promise.catch(() => {
    if (requests.get(key) === entry) requests.delete(key);
  });
  return entry.promise;
}

const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    observer.unobserve(entry.target);
    pending.get(entry.target)?.();
  }
}, { rootMargin: "200px" }) : null;
const pending = new WeakMap();

export function showPostImage(element, id, token, { background = false, lazy = false, permanent = false } = {}) {
  const load = async () => {
    pending.delete(element);
    if (token !== session) return;
    try {
      const url = await postImage(id, token, permanent);
      if (background) element.style.backgroundImage = 'url("' + url + '")';
      else element.src = url;
    } catch {
      if (!background) element.alt = "Foto no disponible";
    }
  };
  if (lazy && observer) {
    pending.set(element, load);
    observer.observe(element);
  } else {
    void load();
  }
}
