const EXACT = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com", "push.services.mozilla.com", "web.push.apple.com", "wns.windows.com"]);

export function supportedPushEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 800) return false;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash || url.pathname === "/") return false;
    return EXACT.has(url.hostname) || url.hostname.endsWith(".push.apple.com") || url.hostname.endsWith(".notify.windows.com");
  } catch { return false; }
}

export function pushKeysValid(keys) {
  const publicKey = keys?.p256dh;
  const auth = keys?.auth;
  return typeof publicKey === "string" && /^[A-Za-z0-9_-]{87}$/.test(publicKey)
    && typeof auth === "string" && /^[A-Za-z0-9_-]{22}$/.test(auth)
    && Buffer.from(publicKey, "base64url")[0] === 4;
}
