// Nexo Liquid · comportamiento del shell
// Solo presentación y accesibilidad: no toca datos, sesión ni API. main.js sigue siendo dueño de la navegación;
// este módulo observa el estado que main.js ya publica (#sec-nombre, --nav-i, atributos hidden del menú).

const $ = id => document.getElementById(id);
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Cristal con refracción en el borde: filtro SVG en backdrop-filter. Solo Chromium lo resuelve bien
// (Android y escritorio); el resto conserva el desenfoque estándar del sistema de materiales.
export function enableRefraction(root = document.documentElement) {
  const chromium = Boolean(navigator.userAgentData?.brands?.some(b => /Chromium/.test(b.brand)));
  if (chromium && CSS.supports("backdrop-filter", "url(#lq-refraccion) blur(1px)")) root.classList.add("lq-refraccion");
  return root.classList.contains("lq-refraccion");
}

// Título grande que se desplaza con el contenido; al salir de la vista, la cabecera se compacta y muestra el título corto.
export function mountHeader({ header = $("nx-top"), titular = $("nx-titular"), body = document.body } = {}) {
  if (!header || !titular) return () => {};
  const nombre = $("sec-nombre"), padre = $("sec-padre");
  const copiar = () => {
    $("nx-titular-txt").textContent = nombre.textContent;
    $("nx-titular-padre").textContent = padre.hidden ? "" : padre.textContent;
  };
  copiar();
  const obs = new MutationObserver(copiar);
  obs.observe(nombre, { childList: true, characterData: true, subtree: true });
  obs.observe(padre, { childList: true, attributes: true, attributeFilter: ["hidden"] });
  // el titular solo existe cuando la cabecera muestra una sección (no en el acceso)
  const sec = $("sec-actual");
  const visible = () => { if (titular.hidden !== sec.hidden) titular.hidden = sec.hidden; marcar(); };
  let pendiente = false;
  function marcar() {
    pendiente = false;
    const y = window.scrollY;
    body.classList.toggle("nx-compacto", y > 36);
    body.classList.toggle("nx-desplazado", y > 4);
  }
  const alDesplazar = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(marcar); } };
  addEventListener("scroll", alDesplazar, { passive: true });
  const obsSec = new MutationObserver(visible);
  obsSec.observe(sec, { attributes: true, attributeFilter: ["hidden"] });
  visible();
  return () => { obs.disconnect(); obsSec.disconnect(); removeEventListener("scroll", alDesplazar); };
}

// Indicador líquido: se estira hacia el destino nuevo y se asienta (sin rebote si se pide menos movimiento).
export function mountNavIndicator(nav = $("v2-nav")) {
  if (!nav) return () => {};
  let previo = nav.style.getPropertyValue("--nav-i");
  const obs = new MutationObserver(() => {
    const actual = nav.style.getPropertyValue("--nav-i");
    if (actual === previo) return;
    nav.style.setProperty("--nav-dir", Number(actual) > Number(previo) ? "1" : "-1");
    previo = actual;
    if (reduceMotion()) return;
    nav.classList.remove("lq-moviendo"); void nav.offsetWidth; nav.classList.add("lq-moviendo");
  });
  obs.observe(nav, { attributes: true, attributeFilter: ["style"] });
  nav.addEventListener("animationend", () => nav.classList.remove("lq-moviendo"));
  return () => obs.disconnect();
}

const normalizar = t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Menú: grupos que se ocultan solos cuando no les queda ninguna fila visible, y búsqueda local de secciones.
export function mountMenu({ menu = $("menu"), items = $("menu-items"), input = $("menu-buscar"), vacio = $("menu-sin"),
  abrir = $("abrir-menu"), buscar = $("buscar-abrir"), actualizar = $("menu-actualizar"), refrescar = $("refrescar") } = {}) {
  if (!menu || !items) return () => {};
  const filas = () => [...items.children].filter(x => x.classList.contains("menu-item"));
  const visibleFila = x => !x.hidden && getComputedStyle(x).display !== "none";
  function ordenarGrupos() {
    let grupo = null, alguno = false;
    // solo se escribe si cambia: reasignar `hidden` genera otra mutación y el observador entraría en bucle
    const cerrar = () => { if (grupo && grupo.id !== "grupo-favs" && grupo.hidden !== !alguno) grupo.hidden = !alguno; };
    [...items.children].forEach(x => {
      if (x.classList.contains("menu-grupo")) { cerrar(); grupo = x; alguno = false; }
      else if (x.classList.contains("menu-item") && visibleFila(x)) alguno = true;
    });
    cerrar();
  }
  function filtrar() {
    const q = normalizar(input.value.trim());
    items.classList.toggle("buscando", Boolean(q));
    let n = 0;
    filas().forEach(x => {
      const coincide = !q || normalizar(x.textContent).includes(q);
      x.classList.toggle("no-coincide", !coincide);
      if (coincide && q && !x.hidden) n += 1;
    });
    if ($("menu-favs").hidden !== Boolean(q)) $("menu-favs").hidden = Boolean(q);
    ordenarGrupos();
    vacio.hidden = !q || n > 0;
    vacio.textContent = q && !n ? `Sin resultados para «${input.value.trim()}».` : "";
  }
  input?.addEventListener("input", filtrar);
  input?.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    const primera = filas().find(x => !x.hidden && !x.classList.contains("no-coincide") && visibleFila(x));
    if (primera) { e.preventDefault(); primera.click(); }
  });
  const obs = new MutationObserver(() => { if (!input.value) ordenarGrupos(); });
  obs.observe(items, { attributes: true, attributeFilter: ["hidden"], subtree: true });
  // al cerrar, la búsqueda se limpia; el botón de búsqueda de la cabecera refleja el estado del menú
  new MutationObserver(() => {
    const abierto = menu.getAttribute("aria-hidden") === "false";
    buscar?.setAttribute("aria-expanded", String(abierto && document.body.classList.contains("lq-busca")));
    if (!abierto) { document.body.classList.remove("lq-busca"); if (input.value) { input.value = ""; filtrar(); } }
  }).observe(menu, { attributes: true, attributeFilter: ["aria-hidden"] });
  buscar?.addEventListener("click", () => {
    document.body.classList.add("lq-busca");
    abrir.click();
    buscar.setAttribute("aria-expanded", "true");
    // main.js mueve el foco al destino activo a los 300 ms; la búsqueda llega después
    setTimeout(() => input.focus({ preventScroll: true }), 340);
  });
  actualizar?.addEventListener("click", () => { $("cerrar-menu").click(); refrescar.click(); });
  ordenarGrupos();
  return () => obs.disconnect();
}

// Transición entre destinos con la View Transitions API: la cabecera y la cápsula quedan fijas (view-transition-name)
// y el contenido se funde. Sin soporte, con movimiento reducido o bajo automatización, el cambio es inmediato,
// así las pruebas siguen viendo el DOM nuevo en el mismo turno.
export function transition(update) {
  if (!document.startViewTransition || reduceMotion() || navigator.webdriver || document.documentElement.classList.contains("fx-sin-anim")) { update(); return; }
  document.startViewTransition(update);
}

export function mountLiquid() {
  enableRefraction();
  mountHeader();
  mountNavIndicator();
  mountMenu();
}
