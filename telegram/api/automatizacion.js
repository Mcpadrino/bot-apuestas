import { mandarResumenes } from "../lib/push.js";
import { backendEnabled, secretMatches } from "../lib/runtime.js";

export default async function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  if (!backendEnabled()) return res.status(503).json({ error: "Integración no habilitada." });
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST." });
  if (!secretMatches(req.headers["x-nexo-job-key"], process.env.NEXO_JOB_KEY)) {
    return res.status(401).json({ error: "No autorizado." });
  }
  if (req.body?.op !== "resumen_push") return res.status(400).json({ error: "Operación desconocida." });
  try {
    return res.status(200).json(await mandarResumenes());
  } catch {
    console.error("automation: resumen_push falló");
    return res.status(500).json({ error: "No se pudo generar el resumen." });
  }
}
