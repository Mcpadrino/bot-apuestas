import { experienciaCuenta } from "../app/experience-contract.js";
import { migrationRpc } from "./migration-v1.js";
import { BETA_BRANCH, config, FASE7_BRANCH, personalPreviewAuthorized } from "./runtime.js";

const enabled = req => [FASE7_BRANCH, BETA_BRANCH].includes(config("VERCEL_GIT_COMMIT_REF"))
  && config("NEXO_FASE7_EXPERIENCIA") === "1" && personalPreviewAuthorized(req);

export async function withExperience(req, profile, token) {
  if (!enabled(req) || !profile?.capacidades_personales?.includes("tema")) return profile;
  const result = await migrationRpc("nexo_fase7_experiencia", "leer", { token }).catch(() => null);
  if (!result) return profile;
  return { ...profile, experiencia_sincronizable:true, experiencia_visual:experienciaCuenta(result.experiencia_visual) };
}

export async function saveExperience(req, res, data, token) {
  if (!enabled(req)) return res.status(409).json({ error:"La sincronización visual aún no está habilitada." });
  const experience = experienciaCuenta(data?.experiencia);
  if (!experience) return res.status(400).json({ error:"Experiencia visual inválida." });
  try {
    return res.status(200).json(await migrationRpc("nexo_fase7_experiencia", "guardar", { token, experiencia:experience }));
  } catch (error) {
    if ([401,403].includes(error.status)) return res.status(403).json({ error:"No tienes permiso para guardar la experiencia." });
    if (error.status === 400) return res.status(400).json({ error:"Experiencia visual inválida." });
    return res.status(503).json({ error:"La sincronización visual no está disponible en este momento." });
  }
}
