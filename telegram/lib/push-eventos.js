import { ESPN_ROUTES, ESPN_SPORTS } from "./espn-sports.js";
import { migrationRpc } from "./migration-v1.js";
import { config } from "./runtime.js";

export const eventTypes = ["resultado", "noticia", "cuenta"];
export const eventProducersEnabled = () => config("NEXO_FASE8_PUSH_EVENTOS") === "1";
const providerId = value => /^[0-9]{1,20}$/.test(String(value));

function articleUrl(raw) {
  if (typeof raw !== "string" || raw.length > 600) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port
      || !/^(www|espndeportes)\.espn\.com(\.mx)?$/.test(url.hostname)) return null;
    url.search = "";
    url.hash = "";
    return url.pathname === "/" ? null : url.href;
  } catch {
    return null;
  }
}

export async function favoriteTeamEvents(source, read = fetch, now = Date.now()) {
  const { tipo, equipo, ruta } = source;
  if (!ESPN_ROUTES.has(ruta) || !/^[0-9]{1,16}$/.test(equipo) || !["resultado", "noticia"].includes(tipo)) return null;
  const path = tipo === "resultado" ? `teams/${equipo}/schedule` : `news?team=${equipo}&lang=es&region=mx&limit=12`;
  const response = await read(ESPN_SPORTS + ruta + "/" + path, { signal:AbortSignal.timeout(4500), redirect:"error" });
  if (!response.ok) throw new Error("ESPN no disponible.");
  const payload = await response.json();
  const list = tipo === "resultado" ? payload.events : payload.articles;
  if (!Array.isArray(list)) throw new Error("ESPN devolvió una fuente incompleta.");
  const events = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const date = Date.parse(tipo === "resultado" ? item.date : item.published);
    if (!providerId(item.id) || !Number.isFinite(date) || date > now || date <= now - 86400000) continue;
    const id = String(item.id);
    if (tipo === "resultado") {
      const competition = item.competitions?.[0];
      const status = competition?.status?.type ?? item.status?.type;
      if (status?.completed === true && status.state === "post" && Array.isArray(competition?.competitors)
        && competition.competitors.length === 2
        && competition.competitors.some(team => String(team.team?.id) === equipo)
        && competition.competitors.every(team => /^\d+(\.\d+)?$/.test(team.score?.value ?? team.score ?? ""))) {
        events.push({ id });
      }
    } else {
      const enlace = articleUrl(item.links?.web?.href);
      const titulo = typeof item.headline === "string" ? Array.from(item.headline.trim()).slice(0, 240).join("") : "";
      if (enlace && titulo && Array.isArray(item.categories)
        && item.categories.some(tag => tag?.type === "team" && String(tag.teamId) === equipo)) {
        events.push({ id, enlace, titulo });
      }
    }
  }
  return events.slice(0, 12);
}

export async function collectFavoriteTeamEvents() {
  const sources = await migrationRpc("nexo_fase8_push_eventos_job", "agenda");
  await Promise.allSettled(sources.map(async source => {
    const events = await favoriteTeamEvents(source);
    if (events) await migrationRpc("nexo_fase8_push_eventos_job", "registrar", { ...source, eventos:events });
  }));
}

export async function recordPasswordChange(user) {
  if (!user?.id || !user.updated_at) return;
  await migrationRpc("nexo_fase8_push_eventos_job", "cuenta", { id:user.id, cambio:user.updated_at });
}
