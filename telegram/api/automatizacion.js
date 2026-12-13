import { mandarResumenes } from "../lib/push.js";
import { dispatchNexoPush } from "../lib/push-nexo.js";
import { migrationRpc } from "../lib/migration-v1.js";
import { backendEnabled, betaMode, BETA_BRANCH, config, migrationMode, migrationPreviewAuthorized, secretMatches } from "../lib/runtime.js";

async function progolMigration(req, res) {
  if (config("VERCEL_GIT_COMMIT_REF") !== BETA_BRANCH || config("NEXO_PROGOL_OPERATIVO") !== "1" || !migrationPreviewAuthorized(req)) {
    return res.status(503).json({ error:"Escritor de Progol en pausa." });
  }
  const key = config("NEXO_JOB_KEY");
  if (key.length < 32 || !secretMatches(req.headers["x-nexo-job-key"],key)) {
    return res.status(401).json({ error:"No autorizado." });
  }
  const { op, datos } = req.body;
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) return res.status(400).json({ error:"Concurso inválido." });
  try {
    return res.status(200).json(await migrationRpc("nexo_progol_operacion",op.slice(7),datos));
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ error:"Concurso inválido." });
    return res.status(503).json({ error:"No se pudo registrar el concurso." });
  }
}

export default async function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  if (req.method === "POST" && req.body?.op === "nexo_push") return dispatchNexoPush(req,res);
  if (req.method === "POST" && migrationMode() && ["progol_guardar","progol_resultados"].includes(req.body?.op)) {
    return progolMigration(req,res);
  }
  if (migrationMode() || !backendEnabled(req)) return res.status(503).json({ error: "Integración no habilitada." });
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST." });
  if (!secretMatches(req.headers["x-nexo-job-key"], process.env.NEXO_JOB_KEY)) {
    return res.status(401).json({ error: "No autorizado." });
  }
  const { op, datos } = req.body || {};
  try {
    if (op === "resumen_push") return res.status(200).json(await mandarResumenes());
    const action = op === "progol_guardar" ? "progol_guardar" : op === "progol_resultados" ? "progol_resultados" : null;
    if (!betaMode() || !action || !datos || typeof datos !== "object" || Array.isArray(datos)) {
      return res.status(400).json({ error: "Operación desconocida." });
    }
    const key = config("SUPABASE_KEY");
    const response = await fetch(config("SUPABASE_URL") + "/rest/v1/rpc/melate", {
      method: "POST",
      headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json" },
      body: JSON.stringify({ p_clave: config("BOT_CLAVE"), p_accion: action, p_datos: datos }),
    });
    if (!response.ok) throw new Error("No se pudo registrar el archivo.");
    return res.status(200).json(await response.json());
  } catch {
    console.error("automatización: operación falló");
    return res.status(500).json({ error: "No se pudo ejecutar la tarea." });
  }
}
