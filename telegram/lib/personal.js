import { equipoPorClave, sugerencias } from "./espn.js";
import { migrationRpc } from "./migration-v1.js";
import { personalPreviewAuthorized } from "./runtime.js";
import { normalizeProfileImage } from "./profile-image.js";

const actions = new Set(["perfil_texto", "tema", "fav", "sugerir", "avatar", "portada"]);
const mediaOperations = new Set(["avatar", "portada"]);
const unavailable = { capacidades: [], personal: null };
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value, limit) => typeof value === "string" && Array.from(value).length <= limit;
const anyOf = (...options) => value => options.includes(value);
const okColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const ids = value => Array.isArray(value) && value.length <= 60
  && value.every(id => typeof id === "string" && /^[a-z][a-z0-9_-]{0,29}$/.test(id));
const imagePath = /^[a-zA-Z0-9./_%?=&~:+@,()-]+$/;

function imageUrl(value, hosts) {
  if (!text(value, 1500)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash
      && hosts(url.hostname) && imagePath.test(url.pathname + url.search);
  } catch { return false; }
}

const espnImage = host => host === "espncdn.com" || host.endsWith(".espncdn.com");
const stadiumImage = host => host === "upload.wikimedia.org" || espnImage(host);

function validBackground(value) {
  return object(value) && Object.keys(value).every(key => ["tipo", "foto", "nombre", "credito"].includes(key))
    && ["ninguno", "degradado", "club", "escudo", "galeria"].includes(value.tipo)
    && (!Object.hasOwn(value, "foto") || (["club", "galeria"].includes(value.tipo) && imageUrl(value.foto, stadiumImage)))
    && (!Object.hasOwn(value, "nombre") || text(value.nombre, 180))
    && (!Object.hasOwn(value, "credito") || text(value.credito, 320));
}

const preferences = {
  estilo: anyOf("clasico", "libreta", "estadio", "estampas"),
  preset: anyOf("original", "editorial", "estadio", "minimal", "neon", "equipo", "clasico", "retro", "propio"),
  acento: value => value === null || okColor(value),
  modo: anyOf("auto", "claro", "oscuro"),
  fondo: validBackground,
  fuerza: value => Number.isInteger(value) && value >= 0 && value <= 100,
  letra: anyOf("chica", "normal", "grande"),
  esquinas: anyOf("redondas", "cuadradas"),
  favs: ids,
  ocultos: ids,
  inicio: value => value === null || ids(value),
  inicioOcultas: ids,
};

export function profileText(value) {
  if (!object(value) || Object.keys(value).some(key => !["nombre", "bio", "frase"].includes(key))) return null;
  const { nombre, bio, frase } = value;
  if (!text(nombre, 50) || !text(bio, 140) || !text(frase, 40) || Array.from(nombre.trim()).length < 2) return null;
  return { nombre: nombre.trim(), bio: bio.trim(), frase: frase.trim() };
}

export function cleanTeam(team, intensidad) {
  const clean = { k: team.k, id: team.id, ruta: team.ruta, nombre: team.nombre, liga: team.liga, intensidad };
  for (const key of ["logo", "liga_logo"]) clean[key] = imageUrl(team[key], espnImage) ? team[key] : null;
  for (const key of ["color", "color2"]) clean[key] = okColor(team[key]) ? team[key] : null;
  return clean;
}

export function validTheme(change) {
  return object(change) && Object.keys(change).length > 0 && Buffer.byteLength(JSON.stringify(change)) <= 8000
    && Object.entries(change).every(([key,value]) => Object.hasOwn(preferences,key) && preferences[key](value));
}

export const isPersonalOperation = op => actions.has(op);

export async function readPersonal(req, token, modal = false) {
  if (!personalPreviewAuthorized(req)) return unavailable;
  const result = await migrationRpc("nexo_fase5_personal", "leer", { token }).catch(() => null);
  if (!result || !Array.isArray(result.capacidades)) return unavailable;
  if (modal && result.capacidades.some(name => mediaOperations.has(name))) {
    result.medios = await migrationRpc("nexo_fase5_medios", "leer", { token }).catch(() => null);
  }
  return result;
}

export function mergePersonal(base, state, modal = false) {
  if (!base || (modal && !base.mio)) return base;
  const { perfil = {}, tema = {}, equipo_fav } = state.personal || {};
  const { nombre, ...text } = perfil;
  const result = { ...base, capacidades_personales: state.capacidades };
  if (nombre) result.nombre = nombre;
  if (modal) {
    const media = state.medios || {};
    result.perfil = { ...base.perfil, ...text };
    if (Object.hasOwn(media, "avatar")) result.foto = media.avatar;
    if (Object.hasOwn(media, "portada")) result.perfil.portada_foto = media.portada;
    if (equipo_fav !== undefined) result.equipo = equipo_fav;
  } else {
    if (Object.keys(tema).length) result.tema = { ...base.tema, ...tema };
    if (equipo_fav !== undefined) result.equipo_fav = equipo_fav;
  }
  return result;
}

export async function personalOperation(req, res, op, data, token) {
  if (!personalPreviewAuthorized(req)) return res.status(409).json({ error: "Los cambios personales aún no están habilitados." });
  if (!object(data)) return res.status(400).json({ error: "Datos personales inválidos." });
  let change;
  if (op === "perfil_texto") {
    change = profileText(data.perfil);
    if (!change) return res.status(400).json({ error: "Revisa el nombre, la frase y la biografía." });
  } else if (op === "tema") {
    change = data.tema;
    if (!validTheme(change)) {
      return res.status(400).json({ error: "Preferencias de diseño inválidas." });
    }
  } else if (mediaOperations.has(op)) {
    if (!(await readPersonal(req, token)).capacidades.includes(op)) {
      return res.status(403).json({ error: "Esta cuenta no tiene permiso para cambiar esa imagen." });
    }
    try { change = await normalizeProfileImage(op, data.imagen); }
    catch { return res.status(400).json({ error: "La imagen está dañada o excede el tamaño permitido." }); }
  } else {
    if (!(await readPersonal(req, token)).capacidades.includes("fav")) {
      return res.status(403).json({ error: "El equipo favorito aún no se puede editar en esta cuenta." });
    }
    if (op === "sugerir") {
      const query = data.texto;
      if (!text(query, 100) || query.trim().length < 2) return res.status(400).json({ error: "Escribe el nombre de un equipo." });
      return res.status(200).json(await sugerencias(query.trim()));
    }
    if (typeof data.k !== "string" || (data.k && !/^[0-9]{1,3}\.[0-9]{1,16}$/.test(data.k))
      || (data.k && !["poco", "mucho"].includes(data.intensidad))) {
      return res.status(400).json({ error: "Selecciona un equipo válido." });
    }
    const team = data.k ? await equipoPorClave(data.k) : null;
    if (data.k && !team) return res.status(404).json({ error: "No encontré ese equipo." });
    change = team ? cleanTeam(team, data.intensidad) : null;
  }
  try {
    const fn = mediaOperations.has(op) ? "nexo_fase5_medios" : "nexo_fase5_personal";
    return res.status(200).json(await migrationRpc(fn, op, { token, cambio: change }));
  } catch (error) {
    if ([401, 403].includes(error.status)) return res.status(403).json({ error: "Esta cuenta no tiene permiso para ese cambio." });
    if (error.status === 400) return res.status(400).json({ error: "El servidor rechazó esos datos." });
    return res.status(503).json({ error: "El guardado personal no está disponible en este momento." });
  }
}
