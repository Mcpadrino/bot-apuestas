function channels(hex) {
  return [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16));
}

export function mixColor(from, to, fraction) {
  const target = channels(to);
  return "#" + channels(from).map((value, index) =>
    Math.round(value + (target[index] - value) * fraction).toString(16).padStart(2, "0")).join("");
}

export function luminance(hex) {
  const [red, green, blue] = channels(hex)
    .map(channel => channel / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrast(first, second) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function accessibleAccent(color, darkMode) {
  const backgrounds = darkMode ? ["#0d1411", "#151f1a"] : ["#eef2ef", "#ffffff"];
  const toward = darkMode ? "#ffffff" : "#000000";
  let accent = color;
  for (let step = 1; backgrounds.some(background => contrast(accent, background) < 4.5); step += 1) {
    accent = mixColor(color, toward, step / 20);
  }
  const ink = contrast(accent, "#000000") >= contrast(accent, "#ffffff") ? "#000000" : "#ffffff";
  return { accent, ink };
}
