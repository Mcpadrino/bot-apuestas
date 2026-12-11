import { timingSafeEqual } from "node:crypto";

const BITACORA_V1_REF = "hvjqftjyzpvnkdsbjmwt";
export const config = (name) => (process.env[name] || "").trim();

export function betaMode() {
  return (config("VERCEL") === "1" && config("VERCEL_ENV") !== "production")
    || config("NEXO_ISOLATED_PREVIEW") === "1";
}

export function isolatedBackendConfigured() {
  const ref = config("NEXO_SUPABASE_REF");
  return config("NEXO_ISOLATED_PREVIEW") === "1"
    && /^[a-z0-9]{20}$/.test(ref)
    && ref !== BITACORA_V1_REF
    && config("SUPABASE_URL") === "https://" + ref + ".supabase.co"
    && Boolean(config("SUPABASE_KEY") && config("NEXO_AUTH_KEY"))
    && config("BOT_CLAVE").length >= 32;
}

export function backendEnabled() {
  return !betaMode() || isolatedBackendConfigured();
}

export function secretMatches(received, configured) {
  if (typeof received !== "string" || !received || !configured) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(configured);
  return a.length === b.length && timingSafeEqual(a, b);
}
