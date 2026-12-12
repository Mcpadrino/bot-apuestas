// Experiencia visual de Nexo Liquid: estilo «Nexo Liquid», material por estilo, nivel de efectos y luz del equipo.
//
// IMPORTANTE (contratos): el servidor (lib/personal.js) valida estrictamente el tema sincronizado
// (estilo, preset, intensidad poco/mucho…). Estos ajustes NO caben en ese contrato, así que viven solo en este
// dispositivo bajo la clave "nexo-experiencia" y nunca se envían en `tema`. Para sincronizarlos entre
// dispositivos hace falta un cambio de backend documentado en docs/HANDOFF-LIQUID-CODEX.md.

const CLAVE = "nexo-experiencia";

export const NIVELES = {
  ligero: { transparencia: false, desenfoque: false, animaciones: false, iluminacion: false },
  equilibrado: { transparencia: true, desenfoque: true, animaciones: true, iluminacion: true },
  completo: { transparencia: true, desenfoque: true, animaciones: true, iluminacion: true },
};
export const AMBIENTES = ["off", "sutil", "equilibrada", "inmersiva"];
export const FX = ["transparencia", "desenfoque", "animaciones", "iluminacion"];

// Material que adopta cada estilo: no todos llevan el mismo cristal.
const MATERIAL_ESTILO = { libreta: "papel", estadio: "ahumado", estampas: "estampa" };
const MATERIAL_PRESET = {
  original: "solido", clasico: "solido", editorial: "claro", minimal: "plano", neon: "neon",
  equipo: "equipo", estadio: "ahumado", retro: "papel", propio: "liquid",
};

function nivelInicial() {
  const c = navigator.connection, poca = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  return c?.saveData || poca ? "equilibrado" : "completo";
}

function normalizar(x) {
  const d = x && typeof x === "object" ? x : {};
  const nivel = ["ligero", "equilibrado", "completo", "medida"].includes(d.nivel) ? d.nivel : null;
  const base = NIVELES[nivel === "medida" || !nivel ? "completo" : nivel];
  const fx = {};
  FX.forEach(k => { fx[k] = typeof d.fx?.[k] === "boolean" ? d.fx[k] : base[k]; });
  return {
    v: 1,
    experiencia: d.experiencia === "liquid" || d.experiencia === "propia" ? d.experiencia : null,
    origen: d.origen === "usuario" ? "usuario" : "auto",
    nivel, fx,
    ambiente: AMBIENTES.includes(d.ambiente) ? d.ambiente : null,
  };
}

let estado = normalizar(null);
try { estado = normalizar(JSON.parse(localStorage.getItem(CLAVE))); } catch (e) {}

export function leer() { return structuredClone(estado); }

export function guardar(cambio) {
  estado = normalizar({ ...estado, ...cambio, fx: { ...estado.fx, ...(cambio.fx || {}) } });
  try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (e) {}
  return leer();
}

// Primera vez con Fase 6: cuentas nuevas (sin diseño guardado) entran en Nexo Liquid;
// quien ya tenía un diseño en este dispositivo conserva el suyo.
export function decidirExperiencia({ hayTemaLocal }) {
  if (!estado.nivel) guardar({ nivel: nivelInicial(), fx: NIVELES[nivelInicial()] });
  if (estado.experiencia) return estado.experiencia;
  return guardar({ experiencia: hayTemaLocal ? "propia" : "liquid", origen: "auto" }).experiencia;
}

// Al llegar el perfil: si la experiencia se decidió sola y la cuenta trae un diseño propio guardado en el servidor,
// se respeta ese diseño (no se sobrescriben preferencias existentes).
export function ajustarConPerfil(temaServidor) {
  if (estado.origen !== "auto" || estado.experiencia !== "liquid" || !temaServidor || typeof temaServidor !== "object") return false;
  const propio = (temaServidor.estilo && temaServidor.estilo !== "clasico") || (temaServidor.preset && temaServidor.preset !== "original") || temaServidor.acento;
  if (!propio) return false;
  guardar({ experiencia: "propia", origen: "auto" });
  return true;
}

export function elegirExperiencia(experiencia) { return guardar({ experiencia, origen: "usuario" }); }

export function materialPara(tema) {
  if (estado.experiencia === "liquid") return "liquid";
  const estilo = tema?.estilo && tema.estilo !== "clasico" ? tema.estilo : null;
  if (estilo && MATERIAL_ESTILO[estilo]) return MATERIAL_ESTILO[estilo];
  return MATERIAL_PRESET[tema?.preset] || "solido";
}

// Luz del equipo: lo elegido aquí manda; si no, se deriva de la intensidad de Mi equipo (Poco → Equilibrada, Mucho → Inmersiva).
export function ambientePara(intensidad) {
  if (estado.ambiente) return estado.ambiente;
  return intensidad === "mucho" ? "inmersiva" : "equilibrada";
}

export function aplicarExperiencia({ tema, intensidad, oscuro, raiz = document.documentElement }) {
  raiz.dataset.material = materialPara(tema);
  raiz.dataset.tono = oscuro ? "oscuro" : "claro";
  raiz.dataset.fx = estado.nivel === "medida" ? "medida" : estado.nivel || "completo";
  raiz.dataset.ambiente = estado.fx.iluminacion ? ambientePara(intensidad) : "off";
  raiz.classList.toggle("fx-sin-transparencia", !estado.fx.transparencia);
  raiz.classList.toggle("fx-sin-desenfoque", !estado.fx.desenfoque || !estado.fx.transparencia);
  raiz.classList.toggle("fx-sin-anim", !estado.fx.animaciones);
  // barra del sistema del mismo tono que el fondo Liquid (con «Mucho» manda el color del equipo que pone aplicarTema)
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && raiz.dataset.material === "liquid" && intensidad !== "mucho") meta.content = oscuro ? "#06080D" : "#F6F4EF";
}

export const animacionesActivas = () => !document.documentElement.classList.contains("fx-sin-anim");
