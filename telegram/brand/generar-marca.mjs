// Genera la identidad Nexo: SVG fuente y PNG rasterizados con Chromium.
//   node brand/generar-marca.mjs        (desde telegram/)
// Resultado: brand/*.svg, favicon.svg, icon-192/512.png, icon-maskable-*.png, apple-touch-icon.png,
// badge-96.png, iconos/*.png (notificaciones), brand/nexo-og.png y el sprite de íconos dentro de index.html.
import { writeFile, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { ICONOS, NOTIFICACIONES, sprite } from "./iconos.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const C = { ink: "#0B1220", graphite: "#141C2B", slate: "#243247", mist: "#EAF0F6", cloud: "#F6F8FB", mint: "#33D1A0", mintDeep: "#0A8A66", blue: "#2D6BFF", orange: "#FF8A3D" };

// ---------- geometría: retícula 48, inclinación de 10.2° (k = 0.18), grosor 6.5
const k = 0.18, Y0 = 24;
const sk = ([x, y]) => [+(x - k * (y - Y0)).toFixed(2), y];
const poly = (pts, dx = 0) => pts.map(([x, y]) => sk([x + dx, y]).join(",")).join(" ");
const PILAR_A = [[10.5, 9], [17, 9], [17, 39], [10.5, 39]], PILAR_B = [[31, 9], [37.5, 9], [37.5, 39], [31, 39]];
const DIAG = [[10.5, 9], [17, 9], [37.5, 39], [31, 39]];
let uid = 0;
// El "corte" separa la diagonal de los pilares con una máscara: funciona sobre cualquier fondo y en una sola tinta.
export function simbolo({ pilar = C.mist, nexo = C.mint, dx = 0 } = {}) {
  const id = "nx-corte-" + (uid++);
  return `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="48"><rect x="-10" y="0" width="220" height="48" fill="#fff"/>` +
    `<polygon points="${poly(DIAG, dx)}" fill="#000" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/></mask></defs>` +
    `<g mask="url(#${id})"><polygon points="${poly(PILAR_A, dx)}" fill="${pilar}"/><polygon points="${poly(PILAR_B, dx)}" fill="${pilar}"/></g>` +
    `<polygon points="${poly(DIAG, dx)}" fill="${nexo}"/>`;
}
export function wordmark({ color = C.mist, nexo = C.mint, x0 = 0 } = {}) {
  const t = 6.5, y1 = 9, y2 = 39, out = [];
  let x = x0;
  const P = (pts, c = color) => out.push(`<polygon points="${poly(pts)}" fill="${c}"/>`);
  out.push(simbolo({ pilar: color, nexo, dx: x - 10.5 }));
  x += 27 + 7.5;
  P([[x, y1], [x + 19, y1], [x + 19, y1 + t], [x, y1 + t]]); P([[x, y1], [x + t, y1], [x + t, y2], [x, y2]]);
  P([[x, 21], [x + 16, 21], [x + 16, 26.5], [x, 26.5]]); P([[x, y2 - t], [x + 19, y2 - t], [x + 19, y2], [x, y2]]); x += 19 + 5.5;
  P([[x, y1], [x + 7.2, y1], [x + 24, y2], [x + 16.8, y2]]); P([[x + 16.8, y1], [x + 24, y1], [x + 7.2, y2], [x, y2]]); x += 24 + 5;
  const w = 23, r = 9.5, ri = r - t, cx = x;
  const d = `M${cx + r},${y1}H${cx + w - r}A${r},${r} 0 0 1 ${cx + w},${y1 + r}V${y2 - r}A${r},${r} 0 0 1 ${cx + w - r},${y2}H${cx + r}A${r},${r} 0 0 1 ${cx},${y2 - r}V${y1 + r}A${r},${r} 0 0 1 ${cx + r},${y1}Z` +
    `M${cx + r},${y1 + t}A${ri},${ri} 0 0 0 ${cx + t},${y1 + r}V${y2 - r}A${ri},${ri} 0 0 0 ${cx + r},${y2 - t}H${cx + w - r}A${ri},${ri} 0 0 0 ${cx + w - t},${y2 - r}V${y1 + r}A${ri},${ri} 0 0 0 ${cx + w - r},${y1 + t}Z`;
  out.push(`<path d="${d}" fill="${color}" fill-rule="evenodd" transform="matrix(1 0 ${-k} 1 ${k * Y0} 0)"/>`);
  return { svg: out.join(""), ancho: x + w - x0 };
}

const svg = (w, h, body, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ${extra}>${body}</svg>`;
const ICONO_W = 48;
const lockup = (color, nexo) => { const m = wordmark({ color, nexo, x0: 6 }); return svg(m.ancho + 10, 48, m.svg, 'role="img" aria-label="Nexo"'); };
const vb = (w, h, body, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 0 ${w + 4} ${h}" ${extra}>${body}</svg>`;
const lockupEslogan = (color, nexo, sub) => {
  const m = wordmark({ color, nexo, x0: 6 });
  return svg(m.ancho + 10, 64, m.svg + `<text x="7" y="58" textLength="${m.ancho - 6}" lengthAdjust="spacingAndGlyphs" font-family="'Barlow Condensed','Arial Narrow',sans-serif" font-weight="600" font-size="9.4" fill="${sub}">DEPORTE. DATOS. COMUNIDAD.</text>`, 'role="img" aria-label="Nexo. Deporte. Datos. Comunidad."');
};
// Ícono de app: losa Nexo Black con retícula de cancha casi imperceptible
const losa = (r = 11) => `<rect width="48" height="48" rx="${r}" fill="${C.ink}"/>` +
  `<g fill="none" stroke="${C.slate}" stroke-width=".5" opacity=".7"><path d="M24 0v48"/><circle cx="24" cy="24" r="9"/></g>`;
const iconoApp = (r, escala = 1) => svg(48, 48, losa(r) + `<g transform="translate(24 24) scale(${escala}) translate(-24 -24)">${simbolo()}</g>`);

const ARCHIVOS = {
  "brand/nexo-isotipo.svg": svg(48, 48, simbolo(), 'role="img" aria-label="Nexo"'),
  "brand/nexo-isotipo-claro.svg": svg(48, 48, simbolo({ pilar: C.ink, nexo: C.mintDeep }), 'role="img" aria-label="Nexo"'),
  "brand/nexo-isotipo-mono.svg": svg(48, 48, simbolo({ pilar: "#000", nexo: "#000" }), 'role="img" aria-label="Nexo"'),
  "brand/nexo-logo.svg": lockup(C.mist, C.mint),
  "brand/nexo-logo-claro.svg": lockup(C.ink, C.mintDeep),
  "brand/nexo-logo-mono.svg": lockup("#000", "#000"),
  "brand/nexo-logo-eslogan.svg": lockupEslogan(C.mist, C.mint, "#93A1B5"),
  "brand/nexo-logo-eslogan-claro.svg": lockupEslogan(C.ink, C.mintDeep, "#5A6678"),
  "favicon.svg": iconoApp(11),
};

const fuente = async (f) => "data:font/woff2;base64," + (await readFile(root + "fonts/" + f)).toString("base64");
async function rasterizar(page, markup, w, h, ruta, fondo = "transparent") {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><head><style>@font-face{font-family:"Barlow Condensed";font-weight:600;src:url(${await fuente("barlow-condensed-latin-600-normal.woff2")})}
    @font-face{font-family:"Archivo";font-weight:100 900;font-stretch:62% 125%;src:url(${await fuente("archivo-latin-var.woff2")})}
    html,body{margin:0;background:${fondo}} body>svg{display:block;width:${w}px;height:${h}px}</style></head><body>${markup}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: root + ruta, omitBackground: fondo === "transparent" });
}

const og = () => {
  const m = wordmark({ x0: 0 });
  return `<div style="width:1200px;height:630px;background:${C.ink};position:relative;overflow:hidden;font-family:Archivo">
  <svg width="1200" height="630" style="position:absolute;inset:0" viewBox="0 0 1200 630"><g fill="none" stroke="${C.slate}" stroke-width="2">
    <rect x="640" y="-40" width="620" height="710" rx="0"/><circle cx="950" cy="315" r="150"/><path d="M950 -40v710"/><rect x="1080" y="185" width="200" height="260"/></g>
    <g stroke="${C.mint}" stroke-width="3" fill="${C.mint}"><path d="M760 470 L950 315 L1120 160" fill="none" stroke-dasharray="2 12" stroke-linecap="round"/>
    <circle cx="760" cy="470" r="9"/><circle cx="950" cy="315" r="9"/><circle cx="1120" cy="160" r="12" fill="${C.ink}" stroke-width="5"/></g></svg>
  <div style="position:absolute;left:88px;top:120px">${vb(m.ancho + 6, 48, m.svg, `width="${(m.ancho + 10) * 4.6}" height="${48 * 4.6}"`)}</div>
  <div style="position:absolute;left:96px;top:370px;color:${C.mist};font:800 54px/1.05 Archivo;font-stretch:115%;font-family:Archivo;letter-spacing:-.01em">Deporte. Datos.<br>Comunidad.</div>
  <div style="position:absolute;left:96px;bottom:70px;color:#93A1B5;font:600 22px Archivo;letter-spacing:.14em;text-transform:uppercase">Marcadores · Análisis · Bitácora personal</div>
  <div style="position:absolute;right:0;top:0;width:14px;height:630px;background:${C.mint}"></div></div>`;
};

const notificacion = (nombre, color) => svg(48, 48, `<rect width="48" height="48" rx="12" fill="${C.ink}"/><rect x=".5" y=".5" width="47" height="47" rx="11.5" fill="none" stroke="${C.slate}"/>` +
  `<g transform="translate(10 10) scale(1.1667)" fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" color="${color}">${ICONOS[nombre]}</g>`);

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
const page = await browser.newPage();
for (const [ruta, contenido] of Object.entries(ARCHIVOS)) await writeFile(root + ruta, contenido + "\n");
await rasterizar(page, iconoApp(11), 192, 192, "icon-192.png");
await rasterizar(page, iconoApp(11), 512, 512, "icon-512.png");
await rasterizar(page, iconoApp(0, .78), 192, 192, "icon-maskable-192.png");
await rasterizar(page, iconoApp(0, .78), 512, 512, "icon-maskable-512.png");
await rasterizar(page, iconoApp(0, .86), 180, 180, "apple-touch-icon.png");
await rasterizar(page, svg(48, 48, simbolo({ pilar: "#fff", nexo: "#fff" })), 96, 96, "badge-96.png");
await rasterizar(page, og(), 1200, 630, "brand/nexo-og.png", C.ink);
for (const [tipo, [nombre, color]] of Object.entries(NOTIFICACIONES)) await rasterizar(page, notificacion(nombre, color), 192, 192, `iconos/${tipo}.png`);
await browser.close();

// Sprite dentro de index.html (entre marcadores) para que los íconos no cuesten peticiones.
const html = await readFile(root + "index.html", "utf8");
// Logotipo e isotipo como símbolos: pilares en currentColor y banda en var(--logo-nexo)
const conVar = (t) => t.replaceAll('fill="__NEXO__"', 'style="fill:var(--logo-nexo,#33D1A0)"');
const wm = wordmark({ color: "currentColor", nexo: "__NEXO__", x0: 6 });
const simbolos = `<symbol id="nx-logo" viewBox="0 0 ${wm.ancho + 10} 48">${conVar(wm.svg)}</symbol>` +
  `<symbol id="nx-iso" viewBox="0 0 48 48">${conVar(simbolo({ pilar: "currentColor", nexo: "__NEXO__" }))}</symbol>`;
const marcado = `<!-- iconos:inicio -->${sprite().replace("</svg>", simbolos + "</svg>")}<!-- iconos:fin -->`;
const nuevo = html.includes("<!-- iconos:inicio -->") ? html.replace(/<!-- iconos:inicio -->[\s\S]*?<!-- iconos:fin -->/, marcado) : html.replace("<body>", "<body>\n" + marcado);
await writeFile(root + "index.html", nuevo);
console.log("Marca generada.");
