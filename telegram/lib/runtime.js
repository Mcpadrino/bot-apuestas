import { timingSafeEqual } from "node:crypto";

// Private integrations are disabled on Vercel Preview until explicitly configured
// against an isolated backend. Local integration tests set their own environment.
export function backendEnabled() {
  return process.env.VERCEL !== "1" || process.env.VERCEL_ENV === "production"
    || process.env.NEXO_ISOLATED_PREVIEW === "1";
}

export function secretMatches(received, configured) {
  if (typeof received !== "string" || !received || !configured) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(configured);
  return a.length === b.length && timingSafeEqual(a, b);
}
