const THEME_FIELDS = [
  "estilo", "preset", "acento", "modo", "fondo", "fuerza", "letra",
  "esquinas", "favs", "ocultos", "inicio", "inicioOcultas",
];

export function themePatch(previous, current) {
  return Object.fromEntries(THEME_FIELDS
    .filter(key => Object.hasOwn(current, key) && JSON.stringify(previous[key]) !== JSON.stringify(current[key]))
    .map(key => [key, current[key]]));
}
