import { AMBIENTES, EXPERIENCIAS, FX, MATERIALES, NIVELES, NIVEL_VALIDO, experienciaCuenta } from "./experience-contract.js";
export { AMBIENTES, FX, MATERIALES, NIVELES };

const CLAVE = "nexo-experiencia";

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

export function normalizar(x) {
  const d = x && typeof x === "object" && [undefined, 1, 2].includes(x.v) ? x : {};
  let nivel = NIVEL_VALIDO(d.nivel) ? d.nivel : null;
  if (d.v === 1 && nivel && nivel !== "medida"
      && FX.some(k => typeof d.fx?.[k] === "boolean" && d.fx[k] !== NIVELES[nivel][k])) nivel = "medida";
  const base = NIVELES[nivel === "medida" || !nivel ? "completo" : nivel];
  const fx = {};
  FX.forEach(k => { fx[k] = nivel === "medida" && typeof d.fx?.[k] === "boolean" ? d.fx[k] : base[k]; });
  return {
    v: 2,
    experiencia: EXPERIENCIAS.includes(d.experiencia) ? d.experiencia : null,
    origen: d.origen === "usuario" ? "usuario" : "auto",
    nivel, fx,
    ambiente: AMBIENTES.includes(d.ambiente) ? d.ambiente : null,
    material: MATERIALES.includes(d.material) ? d.material : "auto",
    sincronizarEfectos: typeof d.sincronizarEfectos === "boolean" ? d.sincronizarEfectos : null,
  };
}

let local = normalizar(null);
try { local = normalizar(JSON.parse(localStorage.getItem(CLAVE))); } catch {}
let estado = local;

export function leer() { return structuredClone(estado); }

export function guardar(cambio) {
  estado = normalizar({ ...estado, ...cambio, fx: { ...estado.fx, ...(cambio.fx || {}) } });
  local = normalizar({ ...local, ...cambio, fx: { ...local.fx, ...(cambio.fx || {}) } });
  try { localStorage.setItem(CLAVE, JSON.stringify(local)); } catch {}
  return leer();
}

export function cargarExperienciaCuenta(valor) {
  const remoto = experienciaCuenta(valor);
  if (!remoto) { estado = local; return; }
  const sincronizarEfectos = local.sincronizarEfectos ?? (remoto.nivel !== null);
  const usarRemoto = sincronizarEfectos && remoto.nivel !== null;
  estado = normalizar({
    ...local, ...remoto, sincronizarEfectos,
    nivel:usarRemoto ? remoto.nivel : local.nivel, fx:usarRemoto ? remoto.fx : local.fx,
  });
}

export function paraCuenta() {
  if (estado.origen !== "usuario") return null;
  const { v, experiencia, origen, ambiente, material, nivel, fx, sincronizarEfectos } = estado;
  return experienciaCuenta({
    v, experiencia, origen, ambiente, material,
    nivel:sincronizarEfectos ? nivel : null, fx:sincronizarEfectos ? fx : null,
  });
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
  const propio = (temaServidor.estilo && temaServidor.estilo !== "clasico") || (temaServidor.preset && temaServidor.preset !== "original")
    || temaServidor.acento || (temaServidor.fondo?.tipo && temaServidor.fondo.tipo !== "ninguno")
    || (temaServidor.modo && temaServidor.modo !== "auto") || (temaServidor.letra && temaServidor.letra !== "normal")
    || (temaServidor.esquinas && temaServidor.esquinas !== "redondas");
  if (!propio) return false;
  guardar({ experiencia: "propia", origen: "auto" });
  return true;
}

export function elegirExperiencia(experiencia) { return guardar({ experiencia, origen: "usuario" }); }

export function tonoForzado(modo) {
  if (estado.experiencia === "nexo-editorial") return "light";
  if (estado.experiencia === "obsidian" || (estado.experiencia === "atmosphere" && modo !== "claro")) return "dark";
  return null;
}

export function materialPara(tema) {
  if (estado.material !== "auto") return estado.material;
  if (estado.experiencia && estado.experiencia !== "propia") return "liquid";
  const estilo = tema?.estilo && tema.estilo !== "clasico" ? tema.estilo : null;
  if (estilo && MATERIAL_ESTILO[estilo]) return MATERIAL_ESTILO[estilo];
  return MATERIAL_PRESET[tema?.preset] || "solido";
}

// Luz del equipo: lo elegido aquí manda; si no, se deriva de la intensidad de Mi equipo (Poco → Equilibrada, Mucho → Inmersiva).
export function ambientePara(intensidad) {
  if (estado.ambiente) return estado.ambiente;
  if (estado.experiencia === "obsidian") return "sutil";
  if (estado.experiencia === "nexo-editorial") return "off";
  return intensidad === "mucho" ? "inmersiva" : "equilibrada";
}

export function aplicarExperiencia({ tema, intensidad, oscuro, raiz = document.documentElement }) {
  raiz.dataset.experiencia = estado.experiencia || "propia";
  raiz.dataset.material = materialPara(tema);
  raiz.dataset.tono = oscuro ? "oscuro" : "claro";
  raiz.dataset.fx = estado.nivel === "medida" ? "medida" : estado.nivel || "completo";
  raiz.dataset.ambiente = estado.fx.iluminacion ? ambientePara(intensidad) : "off";
  raiz.classList.toggle("fx-sin-transparencia", !estado.fx.transparencia);
  raiz.classList.toggle("fx-sin-desenfoque", !estado.fx.desenfoque || !estado.fx.transparencia);
  raiz.classList.toggle("fx-sin-anim", !estado.fx.animaciones);
  // barra del sistema del mismo tono que el fondo Liquid (con «Mucho» manda el color del equipo que pone aplicarTema)
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && estado.experiencia === "obsidian") meta.content = "#06080D";
  else if (meta && estado.experiencia === "nexo-editorial") meta.content = "#F6F4EF";
  else if (meta && raiz.dataset.material === "liquid" && intensidad !== "mucho") meta.content = oscuro ? "#06080D" : "#F6F4EF";
}

export const animacionesActivas = () => !document.documentElement.classList.contains("fx-sin-anim");
