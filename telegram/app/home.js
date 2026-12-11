const OPTIONAL_CARDS = ["banca", "pendientes", "racha", "senales"];

export function orderedCards(cards, preferences, editing = false) {
  const saved = Array.isArray(preferences.inicio) ? preferences.inicio : [];
  const available = Object.keys(cards);
  const order = [...new Set([...saved.filter(key => available.includes(key)), ...available])];
  return editing ? order : order.filter(key => !hiddenCard(key, preferences));
}

export function hiddenCard(key, preferences) {
  const hidden = Array.isArray(preferences.inicioOcultas) ? preferences.inicioOcultas : [];
  const saved = Array.isArray(preferences.inicio) ? preferences.inicio : [];
  return hidden.includes(key) || (OPTIONAL_CARDS.includes(key) && !saved.includes(key));
}

export function relevantGames(games, favorite) {
  const favoriteName = favorite?.nombre?.toLowerCase();
  const rank = (game) => {
    const favoritePlays = favoriteName && [game.local?.nombre, game.visita?.nombre].some(name => {
      const normalized = name?.toLowerCase();
      return normalized && (normalized.includes(favoriteName) || favoriteName.includes(normalized));
    });
    return Number(Boolean(favoritePlays)) * 4 + (game.estado === "in" ? 2 : Number(game.estado === "pre"));
  };
  return games.slice().sort((a, b) => rank(b) - rank(a)).slice(0, 5);
}
