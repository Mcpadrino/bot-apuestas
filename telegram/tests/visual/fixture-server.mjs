// DATOS DE PRUEBA — servidor local para revisión visual de Nexo.
// No usa credenciales, no contacta Supabase ni proveedores deportivos: todas las RPC se responden
// con los fixtures de este archivo. Los nombres de equipos y personas son ficticios.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import fs from "node:fs";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import web from "../../api/web.js";
import img from "../../api/img.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
export const TOKEN = "f".repeat(64);
export const FIXTURE_HOST = "https://fixture.nexo.test";
const ahora = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const H = 3600000;

// Escudos ficticios dibujados como SVG (se sirven desde FIXTURE_HOST, interceptado por Playwright)
const CLUBES = {
  hal: ["Halcones", "#1E4FD8", "#F2C200"], tor: ["Toros del Valle", "#B3261E", "#111111"], nor: ["Atlético Norte", "#0F7B5F", "#FFFFFF"],
  sur: ["Real Sur", "#5B2BD3", "#F6F8FB"], pue: ["Puerto FC", "#0B6FA4", "#FF8A3D"], ser: ["Sierra United", "#2F3B4C", "#33D1A0"],
  lob: ["Lobos", "#3A3A3A", "#C9D5E2"], cap: ["Capitales", "#C2410C", "#FFF4E0"],
};
export function escudoSvg(k) {
  const [n, a, b] = CLUBES[k] || ["?", "#555", "#ccc"];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 3 56 11v20c0 15-10 25-24 30C18 56 8 46 8 31V11z" fill="${a}"/>` +
    `<path d="M32 9 50 15v16c0 11-7 19-18 23V9z" fill="${b}" opacity=".9"/><text x="32" y="40" text-anchor="middle" font-family="Arial" font-weight="700" font-size="16" fill="#fff" stroke="${a}" stroke-width=".6">${n[0]}</text></svg>`;
}
const logo = (k) => `${FIXTURE_HOST}/escudo/${k}.svg`;
const equipo = (k, marcador, extra = {}) => ({ id: k, nombre: CLUBES[k][0], abrev: k, logo: logo(k), marcador, ...extra });

export function crearEscenario(nombre = "normal") {
  const vacio = nombre === "vacio";
  const partidos = vacio ? [] : [
    { id: "9001", ruta: "soccer/mex.1", liga: "Liga Fixture", ligaLogo: null, estado: "in", inicio: iso(ahora - 50 * 60000), detalle: "67′",
      local: equipo("hal", 2), visita: equipo("tor", 1) },
    { id: "9002", ruta: "soccer/mex.1", liga: "Liga Fixture", estado: "in", inicio: iso(ahora - 20 * 60000), detalle: "23′",
      local: equipo("nor", 0), visita: equipo("sur", 0) },
    { id: "9003", ruta: "soccer/mex.1", liga: "Liga Fixture", estado: "pre", inicio: iso(ahora + 3 * H), detalle: "",
      local: equipo("pue", 0), visita: equipo("ser", 0) },
    { id: "9004", ruta: "basketball/nba", liga: "Básquet Fixture", estado: "post", inicio: iso(ahora - 5 * H), detalle: "Final",
      local: equipo("lob", 104, { ganador: false }), visita: equipo("cap", 111, { ganador: true }) },
    { id: "9005", ruta: "soccer/mex.1", liga: "Liga Fixture", estado: "pre", inicio: iso(ahora + 6 * H), detalle: "",
      local: equipo("tor", 0), visita: equipo("nor", 0) },
  ];
  const noticias = vacio ? [] : [
    { titulo: "Noticia de prueba: Halcones remonta y se mete en zona de clasificación", resumen: "Resumen ficticio para revisar la composición editorial.",
      publicada: iso(ahora - 2 * H), imagen: `${FIXTURE_HOST}/foto/estadio.svg`, link: "https://example.test/nota-1", liga: "Liga Fixture" },
    { titulo: "Noticia de prueba: Capitales suma cinco victorias seguidas", publicada: iso(ahora - 4 * H), imagen: null, link: "https://example.test/nota-2", liga: "Básquet Fixture" },
    { titulo: "Noticia de prueba: el calendario de la jornada cambia por clima", publicada: iso(ahora - 7 * H), imagen: null, link: "https://example.test/nota-3", liga: "Liga Fixture" },
    { titulo: "Noticia de prueba: Sierra United presenta a su nuevo entrenador", publicada: iso(ahora - 9 * H), imagen: null, link: "https://example.test/nota-4", liga: "Liga Fixture" },
  ];
  const posts = vacio ? [] : [
    { id: 21, autor: "Ana", uid: "ana", texto: "Halcones presiona muy arriba desde el minuto uno. Si sostiene el ritmo, el segundo tiempo va a ser suyo.",
      creada: iso(ahora - 35 * 60000), expira: iso(ahora + 40 * H), reacciones: { "🔥": 4, "👍": 2 }, mias: ["🔥"] },
    { id: 22, autor: "Marco", uid: "marco", texto: "Mi lectura del partido de hoy (dato de prueba).", foto: true,
      apuesta: { partido: "Toros del Valle @ Halcones", seleccion: "Halcones gana", cuota: 2.1, casa: "Casa A", liga: "Liga Fixture", resultado: null },
      creada: iso(ahora - 2 * H), expira: iso(ahora + 22 * H), reacciones: { "👍": 3 } },
    { id: 23, autor: "Luis", uid: "luis", mio: true, texto: "Capitales llega con 5 triunfos seguidos y defensa top 3 de la conferencia.",
      apuesta: { partido: "Capitales @ Lobos", seleccion: "Capitales gana", cuota: 1.8, casa: "Casa B", liga: "Básquet Fixture", resultado: "gana", marcador: "111-104" },
      creada: iso(ahora - 6 * H), expira: iso(ahora + 2 * H), reacciones: { "🔥": 6, "😂": 1 } },
    { id: 24, autor: "Sofía", uid: "sofia", texto: "¿Alguien más vio la estadística de tiros de esquina? Atlético Norte lleva 9 en el primer tiempo.",
      link: "https://example.test/analisis", creada: iso(ahora - 9 * H), expira: iso(ahora + 30 * H) },
    { id: 31, autor: "Ana", uid: "ana", historia: true, texto: "Así se ve la cancha hoy (historia de prueba).", foto: true, creada: iso(ahora - 30 * 60000), expira: iso(ahora + 23 * H) },
    { id: 32, autor: "Marco", uid: "marco", historia: true, texto: "Mi pronóstico de la jornada.", creada: iso(ahora - 3 * H), expira: iso(ahora + 21 * H),
      apuesta: { partido: "Real Sur @ Atlético Norte", seleccion: "Empate", cuota: 3.3, casa: "Casa A", liga: "Liga Fixture", resultado: null } },
    { id: 33, autor: "Sofía", uid: "sofia", historia: true, texto: "Lista para el clásico.", creada: iso(ahora - 5 * H), expira: iso(ahora + 19 * H) },
  ];
  if (nombre === "largo") for (let i = 0; i < 18; i++) posts.push({ id: 100 + i, autor: ["Ana", "Marco", "Sofía"][i % 3], uid: ["ana", "marco", "sofia"][i % 3],
    texto: `Publicación de prueba número ${i + 1} para revisar un feed largo y su ritmo de lectura.`, creada: iso(ahora - (10 + i) * H), expira: iso(ahora + (20 - i) * H) });
  const perfiles = { ana: { nombre: "Ana", color: "#1E4FD8", emoji: "🦅" }, marco: { nombre: "Marco", color: "#B3261E" },
    sofia: { nombre: "Sofía", color: "#0F7B5F", emoji: "⚡" }, luis: { nombre: "Luis", color: "#2D6BFF", yo: true } };
  const apuestas = vacio ? [] : [
    { id: 501, partido: "Toros del Valle @ Halcones", seleccion: "Halcones gana", casa: "Caliente", cuota: 2.1, prob: 0.52, monto: 10, cartera: "bot", resultado: "pendiente", creada: iso(ahora - 3 * H), logo: logo("hal"), liga: "Liga Fixture" },
    { id: 502, partido: "Capitales @ Lobos", seleccion: "Capitales gana", casa: "Draftea", cuota: 1.8, prob: 0.6, monto: 15, cartera: "bot", resultado: "gana", creada: iso(ahora - 30 * H), cerrada: iso(ahora - 26 * H), logo: logo("cap"), clv: 0.03 },
    { id: 503, partido: "Puerto FC @ Sierra United", seleccion: "Más de 2.5", casa: "Caliente", cuota: 1.95, prob: 0.5, monto: 10, cartera: "bot", resultado: "pierde", creada: iso(ahora - 60 * H), cerrada: iso(ahora - 56 * H), clv: -0.01 },
    { id: 504, partido: "Real Sur @ Atlético Norte", seleccion: "Parlay de 3", casa: "Caliente", cuota: 5.2, monto: 5, cartera: "libre", resultado: "pierde", creada: iso(ahora - 80 * H), cerrada: iso(ahora - 76 * H) },
    { id: 505, partido: "Lobos @ Capitales", seleccion: "Lobos +6.5", casa: "Draftea", cuota: 1.9, prob: 0.55, monto: 12, cartera: "bot", resultado: "gana", creada: iso(ahora - 100 * H), cerrada: iso(ahora - 96 * H), clv: 0.02 },
  ];
  return {
    nombre, partidos, noticias, posts, perfiles, apuestas, caido: nombre === "caido", sesion: true,
    perfil: { nombre: "Luis", tema: {}, equipo_fav: nombre === "equipo" ? { nombre: "Halcones", ruta: "soccer/mex.1", id: "hal", color: "#1E4FD8", color2: "#F2C200", logo: logo("hal"), intensidad: "mucho" } : null },
    bandeja: vacio ? [] : [
      { id: 1, tipo: "comunidad", titulo: "Ana publicó en Comunidad", cuerpo: "Halcones presiona muy arriba…", creado: iso(ahora - 30 * 60000), leido: false, url: "/#comunidad" },
      { id: 2, tipo: "resultados", titulo: "Tu registro se calificó", cuerpo: "Capitales gana · ganada", creado: iso(ahora - 26 * H), leido: true, url: "/#resultados" },
    ],
  };
}

const FOTO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b3b6f"/><stop offset=".55" stop-color="#0f2a4a"/><stop offset=".56" stop-color="#1f7a4f"/><stop offset="1" stop-color="#0f5132"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><g fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4"><rect x="120" y="470" width="960" height="300"/><line x1="600" y1="470" x2="600" y2="770"/><circle cx="600" cy="620" r="70"/></g><g fill="#fff" fill-opacity=".85"><circle cx="200" cy="120" r="18"/><circle cx="1000" cy="120" r="18"/></g><text x="600" y="300" text-anchor="middle" font-family="Arial" font-size="44" fill="#fff" fill-opacity=".7">FOTO DE PRUEBA</text></svg>`;
const FOTO_JPG = fs.readFileSync(new URL("./foto-prueba.jpg", import.meta.url)).toString("base64");
const FOTO_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG1sAAAAASUVORK5CYII=";

export function rutaExterna(route) {
  const u = new URL(route.request().url());
  if (u.pathname.startsWith("/escudo/")) return route.fulfill({ contentType: "image/svg+xml", body: escudoSvg(u.pathname.split("/").pop().replace(".svg", "")) });
  if (u.pathname.startsWith("/foto/")) return route.fulfill({ contentType: "image/svg+xml", body: FOTO });
  return route.fulfill({ status: 404, body: "" });
}

export async function iniciar(escenario = crearEscenario()) {
  const estado = { escenario };
  const fixtureRpc = (fn, action, d) => {
    const e = estado.escenario;
    if (fn === "web") {
      if (action === "login") return d.pass === "prueba123" ? { token: TOKEN } : { error: "Usuario o contraseña incorrectos." };
      if (action === "sesion") return e.sesion && d.token === TOKEN ? "luis" : null;
      if (action === "salir") return true;
      if (action === "todas") return { nombre: "Luis", banca: 200, apuestas: e.apuestas };
    }
    if (fn === "admin") {
      if (action === "registro") return d.codigo === "INVITA1" ? { ok: true } : { error: "Invitación inválida o vencida." };
      if (action === "avisos_get") return { momio: "americano" };
    }
    if (fn === "terminos") return { v: "2026-11-10" };
    if (fn === "comunidad") {
      if (action === "feed") return e.posts;
      if (action === "publicar") { const id = 900 + e.posts.length; e.posts.push({ id, autor: "Luis", uid: "luis", mio: true, historia: d.historia, texto: d.texto, creada: iso(Date.now()), expira: iso(Date.now() + 48 * H) }); return { id, autor: "Luis" }; }
      if (action === "imagen") return "data:image/jpeg;base64," + FOTO_JPG;
      if (action === "reaccionar") return { ok: true };
    }
    if (fn === "perfiles") {
      if (action === "avatares") return e.perfiles;
      if (action === "ver") {
        const p = e.perfiles[d.uid] || { nombre: d.uid };
        const mio = d.uid === "luis";
        return { uid: d.uid, mio, nombre: p.nombre, desde: "2025-08-01", historias: mio ? 0 : 1, logros: ["primera", "racha3"],
          perfil: { bio: mio ? "Datos, futbol y básquet. Bitácora desde 2025." : "Perfil de prueba: le gusta el análisis táctico.", frase: mio ? "Paciencia y datos" : "", color: p.color, emoji: p.emoji, portada: "noche", mostrar_dinero: false },
          equipo: d.uid === "ana" ? { nombre: "Halcones", logo: logo("hal"), color: "#1E4FD8", color2: "#F2C200" } : null,
          stats: { cerradas: 42, ganadas: 23, perdidas: 18, roi: mio ? -3.4 : 6.1, racha: 2, disciplina: 71, neto: mio ? -15 : null, clv: 1.8,
            mejor: { seleccion: "Capitales gana", cuota: 3.4, partido: "Capitales @ Lobos" } },
          muro: [{ id: 22, texto: "Ticket de prueba", creada: iso(ahora - 30 * H), apuesta: { cuota: 2.1, resultado: "gana" }, reacciones: 2 }] };
      }
    }
    if (fn === "mas") {
      if (action === "perfil") return e.perfil;
      if (action === "movimientos") return { neto: 0, libre: { depositado: 0, retirado: 0 }, lista: [] };
      if (action === "tema") { e.perfil.tema = d.tema; return { ok: true }; }
      if (action === "lineas2") return [];
    }
    if (fn === "notif") {
      if (action === "bandeja_n") return e.bandeja.filter(a => !a.leido).length;
      if (action === "bandeja") return { no_leidas: e.bandeja.filter(a => !a.leido).length, lista: e.bandeja };
      if (["gente", "mis", "resumen_quienes"].includes(action)) return [];
    }
    return {};
  };

  const original = globalThis.fetch;
  Object.assign(process.env, { SUPABASE_URL: "https://rpc.test", SUPABASE_KEY: "fixture", BOT_CLAVE: "fixture", TELEGRAM_TOKEN: "" });
  delete process.env.VERCEL;
  globalThis.fetch = async (input, options) => {
    const target = new URL(input);
    if (target.hostname === "rpc.test") {
      const { p_accion, p_datos } = JSON.parse(options.body);
      return Response.json(fixtureRpc(target.pathname.split("/").at(-1), p_accion, p_datos));
    }
    if (target.hostname === "127.0.0.1") return original(input, options);
    throw new Error("El servidor de fixtures no contacta servicios externos: " + target.hostname);
  };
  const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml",
    ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json" };
  const server = createServer(async (req, res) => {
    try {
      const loc = new URL(req.url, "http://localhost");
      const salida = {
        setHeader: (...a) => res.setHeader(...a), status(c) { res.statusCode = c; return this; },
        json(d) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(d)); }, send(d) { res.end(d); }, end() { res.end(); },
      };
      const handler = { "/api/web": web, "/api/img": img }[loc.pathname];
      if (handler) {
        let body = ""; for await (const c of req) body += c;
        req.body = body ? (() => { try { return JSON.parse(body); } catch { return body; } })() : undefined;
        req.query = Object.fromEntries(loc.searchParams);
        return await handler(req, salida);
      }
      const e = estado.escenario;
      if (loc.pathname === "/api/hoy") return e.caido ? salida.status(502).json({ error: "No se pudieron leer los marcadores." }) : salida.json({ partidos: e.partidos });
      if (loc.pathname === "/api/noticias") return e.caido ? salida.status(502).json({ error: "Fuente caída" }) : salida.json({ noticias: e.noticias, datos: [] });
      if (loc.pathname === "/api/deportes") {
        if (loc.searchParams.get("op") === "equipo") return salida.json({ nombre: "Halcones", logo: logo("hal"), record: "9-4-3",
          ultimos: ["G", "G", "E", "P", "G"].map((res, i) => ({ id: "u" + i, res, rival: "Rival " + (i + 1), fecha: iso(ahora - (i + 1) * 7 * 24 * H) })),
          proximos: [{ id: "p1", rival: "Toros del Valle", local: true, logo: logo("tor"), fecha: iso(ahora + 3 * 24 * H) }],
          posicion: { pos: 3, total: 18, pts: 30 }, noticias: [] });
        if (loc.searchParams.get("op") === "estadios") return salida.json({ galeria: [] });
        // Ficha de partido (op=partido) con la forma que devuelve lib/espn.js
        const p0 = e.partidos[0] || { local: equipo("hal", 0), visita: equipo("tor", 0), estado: "pre", detalle: "", liga: "Liga Fixture" };
        return salida.json({ estado: p0.estado, detalle: p0.detalle, liga: p0.liga, estadio: "Estadio de prueba", ciudad: "Ciudad Fixture",
          equipos: [{ ...p0.local, lado: "home" }, { ...p0.visita, lado: "away" }],
          eventos: [{ min: "12'", equipo: p0.local.id, gol: true, tipo: "goal", jugador: "Jugador Ficticio 9", marcador: "1-0", detalle: "Remate de cabeza." },
            { min: "34'", equipo: p0.visita.id, gol: false, tipo: "yellow card", jugador: "Jugador Ficticio 4", detalle: "Falta táctica." }],
          stats: [{ nombre: "Posesión", valores: { [p0.local.id]: "54", [p0.visita.id]: "46" } }, { nombre: "Tiros", valores: { [p0.local.id]: "11", [p0.visita.id]: "7" } }],
          alineaciones: [], lideres: [], noticias: [] });
      }
      if (loc.pathname === "/api/melate") {
        if (loc.searchParams.get("op") === "progol") return salida.json([{ juego: "progol", concurso: 901, datos: { partidos: [
          { n: 1, local: "Atlético Norte", visita: "Real Sur", p: { L: 0.46, E: 0.27, V: 0.27 } },
          { n: 2, local: "Halcones", visita: "Toros del Valle", p: { L: 0.52, E: 0.25, V: 0.23 } },
          { n: 3, local: "Puerto FC", visita: "Sierra United", p: { L: 0.38, E: 0.3, V: 0.32 } }] }, resultados: { partidos: ["L", "E"] } }]);
        if (loc.searchParams.get("op") === "ver" || loc.searchParams.get("op") === "registro") return salida.json({ sorteos: [], registro: [] });
        const sorteos = Array.from({ length: 60 }, (_, i) => { const r = [...new Set(Array.from({ length: 9 }, (_, k) => ((i * 7 + k * 11) % 56) + 1))].slice(0, 7);
          while (r.length < 7) r.push(((r.at(-1) + 5) % 56) + 1); return [4000 + i, iso(ahora - (60 - i) * 3.5 * 24 * H).slice(0, 10), ...r]; });
        return salida.json({ juego: "melate", nombre: "Melate", n: 56, sorteos });
      }
      if (loc.pathname === "/api/lol") return salida.json({ partidos: [] });
      if (loc.pathname.startsWith("/api/")) return salida.json({});
      const file = resolve(root, "." + (loc.pathname === "/" ? "/index.html" : loc.pathname));
      if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) return salida.status(404).end();
      const data = await readFile(file);
      res.setHeader("Content-Type", tipos[extname(file)] || "application/octet-stream");
      res.end(data);
    } catch (error) { res.statusCode = error.code === "ENOENT" ? 404 : 500; res.end(); }
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  return {
    url: "http://127.0.0.1:" + server.address().port, estado,
    cerrar: () => { globalThis.fetch = original; return new Promise(ok => server.close(ok)); },
  };
}
