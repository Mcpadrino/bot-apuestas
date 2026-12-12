import { timingSafeEqual } from "node:crypto";

export const BITACORA_V1_REF = "hvjqftjyzpvnkdsbjmwt";
export const MIGRATION_BRANCH = "nexo/migracion-bitacora-v1";
export const FASE5_BRANCH = "nexo/fase5-social";
export const FASE7_BRANCH = "nexo/fase7-integracion-liquid";
export const BETA_BRANCH = "nexo/beta";
export const BETA_HOST = "bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app";
export const config = (name) => (process.env[name] || "").trim();

export function personalMode() {
  return [FASE5_BRANCH, FASE7_BRANCH, BETA_BRANCH].includes(config("VERCEL_GIT_COMMIT_REF"));
}

export function migrationMode() {
  return config("NEXO_V1_PREVIEW") === "1" || config("VERCEL_GIT_COMMIT_REF") === MIGRATION_BRANCH || personalMode();
}

export function betaMode() {
  return migrationMode() || (config("VERCEL") === "1" && config("VERCEL_ENV") !== "production")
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

// Flag alone is never enough. Bind the shared project to one branch, one build and its public alias.
export function migrationPreviewAuthorized(req) {
  const branch = config("VERCEL_GIT_COMMIT_REF");
  const sha = config("NEXO_V1_COMMIT");
  const host = config("NEXO_V1_HOST");
  return config("NEXO_V1_PREVIEW") === "1"
    && config("VERCEL") === "1" && config("VERCEL_ENV") === "preview"
    && (branch === MIGRATION_BRANCH || personalMode())
    && /^[a-f0-9]{40}$/.test(sha) && config("VERCEL_GIT_COMMIT_SHA") === sha
    && /^[a-z0-9-]+\.vercel\.app$/.test(host)
    && (branch !== BETA_BRANCH || host === BETA_HOST)
    && config("VERCEL_BRANCH_URL") === host && req?.headers?.host === host
    && /^[a-f0-9]{64}$/.test(config("NEXO_V1_BACKUP_SHA"))
    && config("SUPABASE_URL") === "https://" + BITACORA_V1_REF + ".supabase.co"
    && Boolean(config("SUPABASE_KEY") && config("NEXO_AUTH_KEY") && config("NEXO_V1_SERVICE_KEY") && config("BOT_CLAVE"));
}

export function personalPreviewAuthorized(req) {
  return personalMode() && config("NEXO_FASE5_PERSONAL") === "1" && migrationPreviewAuthorized(req);
}

export function backendEnabled(req) {
  if (migrationMode()) return migrationPreviewAuthorized(req);
  return !betaMode() || isolatedBackendConfigured();
}

export function secretMatches(received, configured) {
  if (typeof received !== "string" || !received || !configured) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(configured);
  return a.length === b.length && timingSafeEqual(a, b);
}
