const GROUPS = {
  inicio: ["inicio"],
  hoy: ["hoy", "tablas", "equipo", "archivo", "laboratorio", "melate", "progol", "guru", "duelo", "lineas", "practica"],
  comunidad: ["comunidad", "quiniela", "retos", "opiniones"],
  resultados: ["resultados", "normal", "bot", "mate", "conviene"],
  perfil: ["perfil", "configuracion", "diseno", "avisos", "admin"],
};

const ALIASES = new Map([
  ["deportes", "hoy"], ["marcadores", "hoy"],
  ["bitacora", "resultados"], ["historial", "resultados"], ["mis-apuestas", "normal"],
  ["personalizacion", "diseno"], ["notificaciones", "avisos"],
]);

export function resolveRoute(route, sections, isAdmin) {
  const resolved = ALIASES.get(route) || route;
  if (!Object.values(GROUPS).some(routes => routes.includes(resolved))) return "inicio";
  if (!Object.hasOwn(sections, resolved) || (resolved === "admin" && !isAdmin)) return "inicio";
  return resolved;
}

export function mainRoute(route) {
  return Object.keys(GROUPS).find(key => GROUPS[key].includes(route));
}
