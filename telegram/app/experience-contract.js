export const EXPERIENCIAS = ["liquid", "obsidian", "nexo-editorial", "atmosphere", "propia"];
export const AMBIENTES = ["off", "sutil", "equilibrada", "inmersiva"];
export const FX = ["transparencia", "desenfoque", "animaciones", "iluminacion"];
export const NIVELES = {
  ligero: { transparencia:false, desenfoque:false, animaciones:false, iluminacion:false },
  equilibrado: { transparencia:true, desenfoque:true, animaciones:true, iluminacion:true },
  completo: { transparencia:true, desenfoque:true, animaciones:true, iluminacion:true },
};
export const MATERIALES = ["auto", "liquid", "solido"];
export const NIVEL_VALIDO = nivel => nivel === "medida" || Object.hasOwn(NIVELES, nivel);
const keys = x => x && typeof x === "object" && !Array.isArray(x) && Object.keys(x);

export function experienciaCuenta(valor) {
  const campos = ["v", "experiencia", "origen", "ambiente", "material", "nivel", "fx"];
  const actual = keys(valor);
  if (!actual || actual.length !== campos.length || actual.some(k => !campos.includes(k))
      || valor.v !== 2 || valor.origen !== "usuario" || !EXPERIENCIAS.includes(valor.experiencia)
      || ![null, ...AMBIENTES].includes(valor.ambiente) || !MATERIALES.includes(valor.material)) return null;
  const { nivel, fx } = valor;
  if (nivel === null && fx === null) return valor;
  const toggles = keys(fx);
  if (!NIVEL_VALIDO(nivel) || !toggles || toggles.length !== FX.length
      || toggles.some(k => !FX.includes(k) || typeof fx[k] !== "boolean")) return null;
  if (nivel !== "medida" && FX.some(k => fx[k] !== NIVELES[nivel][k])) return null;
  return valor;
}
