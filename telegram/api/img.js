import { findMigrationSession, migrationCommunity, migrationRpc } from "../lib/migration-v1.js";
import { webSession } from "../lib/beta-auth.js";
import { backendEnabled, config, migrationMode } from "../lib/runtime.js";
import { socialEnabled, socialId } from "../lib/social.js";
import { guestSocialEnabled } from "../lib/invitados.js";

const env = (key) => (process.env[key] || "").trim();

async function rpc(fn, accion, datos) {
  const key = env("SUPABASE_KEY");
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: key, authorization: "Bearer " + key },
    body: JSON.stringify({ p_clave: env("BOT_CLAVE"), p_accion: accion, p_datos: datos }),
  });
  if (!r.ok) throw new Error("No se pudo consultar la imagen.");
  return r.json();
}

export default async function handler(req, res) {
  res.setHeader("cache-control", "private, no-store");
  res.setHeader("x-content-type-options", "nosniff");
  if (!backendEnabled(req)) return res.status(503).end();
  if (req.method !== "GET") return res.status(405).end();

  const post=req.query?.post;
  const legacyToken = /^Bearer ([a-f0-9]{64})$/i.exec(req.headers.authorization || "")?.[1];
  const token = webSession(req, legacyToken);
  if (post!=null) {
    if (!socialId(post)) return res.status(400).end();
    if (!token) return res.status(401).end();
    if (config("NEXO_FASE8_SOCIAL_INVITADOS")!=="1" || !socialEnabled(req)) return res.status(404).end();
    try {
      if (!guestSocialEnabled(req) && !await findMigrationSession(token)) return res.status(404).end();
      const jpeg=await migrationRpc("nexo_fase5_publicaciones","foto",{token,id:post});
      if (typeof jpeg!=="string" || jpeg.length>240000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(jpeg)) return res.status(404).end();
      res.setHeader("content-type","image/jpeg");
      return res.status(200).send(Buffer.from(jpeg,"base64"));
    } catch {return res.status(404).end();}
  }

  const rawId = req.query?.id;
  if (typeof rawId !== "string" || !/^[1-9]\d*$/.test(rawId)) return res.status(400).end();
  const id = Number(rawId);
  if (!Number.isSafeInteger(id)) return res.status(400).end();

  if (!token) return res.status(401).end();

  try {
    const migration = migrationMode();
    const usuario = migration ? await findMigrationSession(token) : await rpc("web", "sesion", { token });
    if (!usuario) return res.status(401).end();
    const dataUrl = socialEnabled(req) ? await migrationRpc("nexo_fase5_social", "imagen_historica", { token, id_historico:id })
      : migration ? await migrationCommunity("imagen", { usuario, id }) : await rpc("comunidad", "imagen", { usuario, id });
    const match = typeof dataUrl === "string" && /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match || match[2].length > 600000) return res.status(404).end();
    res.setHeader("content-type", match[1]);
    return res.status(200).send(Buffer.from(match[2], "base64"));
  } catch {
    console.error("img: consulta no disponible");
    return res.status(500).end();
  }
}
