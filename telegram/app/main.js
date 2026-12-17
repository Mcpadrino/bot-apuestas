import { bindBetaAccess } from "./beta-access.js";
import { registerPwa } from "./pwa-update.js";
import { resetPendingReads, sportsData, webRequest } from "./api.js";
import { sessionToken, setSession, watchSession } from "./session.js";
import { mainRoute, resolveRoute } from "./navigation.js";
import { postImage, resetPostImages, showPostImage } from "./post-images.js";
import { hiddenCard, orderedCards, relevantGames } from "./home.js";
import { accessibleAccent, luminance as luz, mixColor as mezclar } from "./theme.js";
import { themePatch } from "./personal-settings.js";
import { mountPermanentPosts } from "./permanent-posts.js";
import { mountReports, mountSocial } from "./social.js";
import { mountBitacora } from "./bitacora-personal.js";
import { mountStories } from "./historias-nexo.js";
import { mountPush } from "./push-nexo.js";
import { invitedRoutes, mountInvitedBeta } from "./invitados.js";
import { mountLiquid, transition } from "./liquid.js";
import { AMBIENTES, FX, NIVELES, animacionesActivas, ajustarConPerfil, aplicarExperiencia, cargarExperienciaCuenta, decidirExperiencia, elegirExperiencia, guardar as guardarExperiencia, leer as leerExperiencia, paraCuenta as experienciaParaCuenta, tonoForzado } from "./experiencia.js";

const $ = id => document.getElementById(id);
const bitacora = mountBitacora($("bp-panel"), api);
const socialReports = mountReports($("nx-social-reporte"), api);
const social = mountSocial($("nx-social"), {
  api,
  goProfile: () => irA("perfil"),
  report: socialReports.open,
  invalidateFeed: () => permanentPosts.reset(),
  showPhoto: (element,id) => showPostImage(element,id,token,{ lazy:true, permanent:true }),
  setOwnLayout(own) {
    // perfil propio: portada, edición y configuración; perfil ajeno: solo lo que muestra el módulo social
    $("nx-perfil-identidad").hidden = !own;
    document.body.classList.toggle("pf-ajeno", !own);
    if (!own) $("pf-tj-actividad").hidden = true;
  },
});
const permanentPosts = mountPermanentPosts($("publicaciones-nexo"), api, {
  onPublished: () => cerrarHoja(false),
  preparePhoto: comprimir,
  showPhoto: (element,id) => showPostImage(element,id,token,{ lazy:true, permanent:true }),
  openProfile: social.person,
  report: socialReports.open,
});
const ownStories = mountStories($("nx-historias-nexo"), api, social.person);
const pushCenter = mountPush($("np-panel"),api,{
  deviceName:nombreCel,social,navigate:irA,
  openMatch(ruta,id) {
    irA("deportes");
    abrirModalFicha("Partido");
    void abrirFicha(ruta,id);
  },
});
const invitedBeta=mountInvitedBeta(api,async(message)=>{
  const generation=sesionGeneracion;
  const updated=await cargarPerfil();
  if (generation!==sesionGeneracion) return;
  irA("inicio");
  estado(message);
  return updated;
},async()=>{
  await social.person();
  const reports=$("nx-social-mod");
  if (!reports.hidden) {reports.open=true;reports.scrollIntoView();}
});
$("nx-social-buscar-comunidad").onclick = social.search;
const fmt = n => (n < 0 ? "-$" : "$") + Math.abs(n).toFixed(2);
const sign = n => (n > 0 ? "+" : "") + fmt(n);
const clase = n => "num " + (n > 0 ? "pos" : n < 0 ? "neg" : "");
const fecha = t => t ? new Date(t).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "";

function aDecimal(txt) {
  const t = String(txt || "").replace(/\s/g, "").replace(/[−–—]/g, "-");
  const n = parseFloat(t);
  if (!isFinite(n)) return null;
  if (/^[+-]/.test(t) && Math.abs(n) >= 100) return n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n);
  if (n >= 100) return 1 + n / 100;          // "175" sin signo = +175 (nadie paga 175.00 decimal)
  return n > 1 ? n : null;
}
function soloAmericano(d) { return d >= 2 ? "+" + Math.round((d - 1) * 100) : "-" + Math.round(100 / (d - 1)); }
// Formato de momio que eligió el usuario: todo lo que se ve en la página se muestra así (se guarda siempre en decimal)
let MOMIO = (() => { try { return localStorage.getItem("momio") || "americano"; } catch (e) { return "americano"; } })();
function aAmericano(d) { d = Number(d); return MOMIO === "decimal" ? d.toFixed(2) : soloAmericano(d); }
function momioDoble(d) { d = Number(d); return MOMIO === "decimal" ? `${d.toFixed(2)} (${soloAmericano(d)})` : `${soloAmericano(d)} (${d.toFixed(2)})`; }
async function cambiarMomio(f, guardar = true) {
  MOMIO = f === "decimal" ? "decimal" : "americano";
  try { localStorage.setItem("momio", MOMIO); } catch (e) {}
  if (guardar) { try { await api("momio_set", { momio: MOMIO }); } catch (e) {} if (yo) yo.momio = MOMIO; }
  document.querySelectorAll("[data-momio]").forEach(b => b.setAttribute("aria-pressed", b.dataset.momio === MOMIO));
  if (listo) { try { render(); } catch (e) {} if (typeof pintarSenales === "function" && senalesDatos) pintarSenales(); irA(vista); }
}
function ganancia(b) { return b.resultado === "gana" ? b.monto * (b.cuota - 1) : b.resultado === "pierde" ? -b.monto : 0; }
function esperada(b) { return b.prob ? b.monto * (b.prob * b.cuota - 1) : 0; }

let limiteSemanal = 0;
let apuestas = [], bancaInicial = 200, listo = false, confirmando = null, cobrando = null;
let vista = "bot", filtro = "todas";
let token = sessionToken();
let sesionGeneracion = 0;
let guestAccount=false;
let guestJournal=false;
let guestCommunity=false;
const guestCanOpen = view => invitedRoutes.has(view) || (guestJournal && ["resultados","normal"].includes(view))
  || (guestCommunity && ["comunidad","avisos"].includes(view));
resetPostImages(token);

function guardarSesion(next) {
  resetPendingReads();
  token = next;
  sesionGeneracion++;
  resetPostImages(next);
  return setSession(next);
}

async function api(op, datos) {
  const requestedWith = token;
  const requestedGeneration = sesionGeneracion;
  try {
    const result = await webRequest(op, { token: requestedWith, datos });
    if (sesionGeneracion !== requestedGeneration) throw new DOMException("Cambió la sesión.", "AbortError");
    return result;
  } catch (error) {
    if (error.status === 401 && sesionGeneracion === requestedGeneration && token) {
      salirLocal();
      mostrarLogin(error.message);
      error.auth = true;
    }
    throw error;
  }
}
function estado(msg) { const s = $("status"); s.textContent = msg || ""; s.hidden = !msg; }
function mostrarLogin(msg) {
  guestAccount=false;
  guestJournal=false;
  guestCommunity=false;
  $("nx-feed-historico-titulo").hidden=$("feed").hidden=$("pub").hidden=false;
  $("normal-historico").hidden=false;
  $("bp-nota-historica").hidden=false;
  invitedBeta.reset();
  document.querySelectorAll("[data-v2]").forEach(button=>{button.disabled=false;button.removeAttribute("title");});
  $("v2-nav").hidden = true;
  $("menu-admin").hidden = true;
  window.__dueno = false;
  yo = perfil = null;
  cerrarHoja(false);
  cargarExperienciaCuenta(null);
  experienciaAnterior = null;
  permanentPosts.reset();
  permanentPosts.configure(false);
  social.reset();
  socialReports.reset();
  $("nx-social-buscar-comunidad").hidden = true;
  avatares = {};
  avataresT = 0; document.querySelectorAll(".vista").forEach(d => d.hidden = true);
  $("hz-global").hidden = true; hzAbierto = false;
  [...["v-bot", "v-normal", "v-reg", "v-resultados", "v-comunidad", "v-hoy", "v-lineas", "v-quiniela", "v-retos", "v-practica", "v-equipo", "v-opiniones", "v-avisos", "v-admin", "v-mate", "v-melate", "v-progol", "v-archivo", "v-duelo"], "quien", "abrir-menu", "sec-actual"].forEach(id => $(id).hidden = true);
  $("marca").hidden = false; cerrarMenu();
  $("v-login").hidden = false; estado(msg || "");
}
function salirLocal() {
  sesionGeneracion++;
  resetPendingReads();
  token = null;
  if ("caches" in window) caches.delete("compartido").catch(()=>{});
  setSession(null);
  resetPostImages();
  bitacora.reset();
  ownStories.reset();
  pushCenter.reset();
  listo = false;
  document.querySelectorAll('[role="dialog"]').forEach(dialog => { dialog.hidden = true; });
  document.body.style.overflow = "";
  $("hz-mini").hidden = true;
  clearTimeout(hoyTimer);
  clearTimeout(feedTimer);
  clearTimeout(guardarTimer);
}
watchSession(() => {
  // Otra pestaña ya cambió la sesión. No modificar su almacenamiento ni reenviar formularios.
  sesionGeneracion++;
  token = null;
  resetPendingReads();
  document.body.hidden = true;
  location.reload();
});
async function cargar() {
  if (!token) { mostrarLogin(); return; }
  const generation = sesionGeneracion;
  estado("Cargando…");
  try {
    const requestedWith = token;
    const [r, mv] = await Promise.all([api("todas"), guestAccount ? null : api("movimientos").catch(() => null)]);
    if (requestedWith !== token) return;
    if (r.invitado) {
      guestAccount=true;
      guestJournal=r.bitacora===true;
      guestCommunity=r.social===true;
      $("nx-feed-historico-titulo").hidden=$("feed").hidden=$("pub").hidden=true;
      $("normal-historico").hidden=true;
      $("bp-nota-historica").hidden=true;
      apuestas=[];
      listo=true;estado("");
      $("v-login").hidden=true;$("quien").hidden=false;$("abrir-menu").hidden=false;
      $("marca").hidden=true;$("sec-actual").hidden=false;$("menu-nombre").textContent=r.nombre||"Invitado";
      document.querySelectorAll("[data-v2]").forEach(button=>{
        button.disabled=!guestCanOpen(button.dataset.v2);
        if (button.disabled) button.title="Aún en preparación para invitados";
      });
      const loaded = await cargarPerfil();
      if (generation !== sesionGeneracion) return;
      irA(vista);
      if (loaded) invitedBeta.show(loaded);
      else estado("No se pudo actualizar el perfil. Comprueba tu conexión y vuelve a cargar Nexo.");
      if (guestCommunity) { bjContar(); bjDesdeUrl(); }
      return;
    }
    bancaInicial = Number(r.banca) || 200;          // ya incluye retiros y depósitos
    limiteSemanal = Number(r.limite) || 0;
    movs = mv || { neto: 0, libre: { depositado: 0, retirado: 0 }, lista: [] };
    $("cfg-banca").value = +(bancaInicial - Number(movs.neto || 0)).toFixed(2);
    pintarMovs();
    $("q-nombre").textContent = "";
    $("b-saludo").textContent = r.nombre ? `Hola, ${r.nombre} · seguimiento de señales` : "Seguimiento de señales";
    apuestas = (r.apuestas || []).map(x => ({
      id: String(x.id), partido: String(x.partido || ""), seleccion: String(x.seleccion || ""), casa: String(x.casa || ""),
      cuota: Number(x.cuota) || 2, prob: x.prob ? Number(x.prob) : null, monto: Number(x.monto) || 0,
      cartera: x.cartera === "libre" ? "normal" : "bot",
      marcador: x.marcador ? String(x.marcador) : "", logo: /^https:\/\//.test(x.logo || "") ? x.logo : "",
      liga: x.liga ? String(x.liga) : "", ligaLogo: /^https:\/\//.test(x.liga_logo || "") ? x.liga_logo : "",
      resultado: String(x.resultado || "pendiente"), creada: Date.parse(x.creada) || 0,
      cerrada: x.cerrada ? Date.parse(x.cerrada) : null,
      clv: x.clv != null ? Number(x.clv) : null, probCierre: x.prob_cierre != null ? Number(x.prob_cierre) : null,
      cobro: x.cobro != null ? Number(x.cobro) : null, montoOrig: x.monto_original != null ? Number(x.monto_original) : null,
      cuotaOrig: x.cuota_original != null ? Number(x.cuota_original) : null }));
    listo = true; estado("");
    setTimeout(revisarCompartido, 300); hzRefrescar(true);
    // bienvenida: si se viene de la pantalla de acceso, la app entra con un movimiento breve (no retrasa nada)
    if (!$("v-login").hidden) { document.body.classList.add("nx-bienvenida"); setTimeout(() => document.body.classList.remove("nx-bienvenida"), 900); }
    $("v-login").hidden = true; $("quien").hidden = false; $("abrir-menu").hidden = false;
    $("marca").hidden = true; $("sec-actual").hidden = false;
    $("menu-nombre").textContent = r.nombre || "—";
    if (!perfil) cargarPerfil();
    revisarYo(); revisarFondoClub();
    revisarTerminos();
    irA(vista);
  } catch (e) {
    if (generation === sesionGeneracion) estado(e.message || "No se pudo cargar. Toca Actualizar.");
  }
}
async function hacer(op, datos, errorTxt) {
  try { await api(op, datos); await cargar(); return true; }
  catch (e) { e.auth ? mostrarLogin(e.message) : estado(e.message || errorTxt); return false; }
}

// ---------------------------------------------------------------- vistas
const SECCIONES = {
  inicio: ["🏠", "Inicio"], laboratorio: ["🧪", "Laboratorio"], perfil: ["👤", "Perfil"], tablas: ["📊", "Clasificaciones"], diseno: ["🎨", "Personalización"],
  bot: ["🤖", "Seguimiento de señales"], conviene: ["✅", "Comparador"], mate: ["🧮", "Análisis de rendimiento"], normal: ["🎲", "Mis apuestas"], resultados: ["📜", "Historial y estadísticas"],
  hoy: ["📺", "Marcadores"], melate: ["🎱", "Melate"], progol: ["⚽", "Progol"], duelo: ["🥊", "Modelo vs. mercado"], archivo: ["🗄️", "Partidos pasados"],
  lineas: ["📈", "Movimiento de líneas"], guru: ["🔮", "Modelos predictivos"], lol: ["🐉", "LoL Worlds"], comunidad: ["💬", "Comunidad"], quiniela: ["🏆", "Quiniela"], retos: ["⚔️", "Retos"],
  practica: ["🎮", "Práctica"], juegos: ["🕹️", "Minijuegos"], equipo: ["⭐", "Mi equipo"], opiniones: ["📝", "Opiniones"], avisos: ["🔔", "Notificaciones"], configuracion: ["⚙️", "Configuración"], admin: ["🛠️", "Administrador"] };
const rutasArchivadas = new Set(["practica","quiniela","retos","opiniones"]);
function irA(v) {
  vista = resolveRoute(v, SECCIONES, yo?.dueno);
  if (document.documentElement.dataset.consultaV1 === "1" &&
      rutasArchivadas.has(vista)) {
    const nombre = SECCIONES[vista][1];
    vista = vista === "opiniones" && (!guestAccount || guestCommunity) ? "comunidad" : "inicio";
    estado(nombre + " pertenece a Bitácora y aún no está disponible en esta Beta.");
  }
  if (guestAccount) {
    if (!guestCanOpen(vista)) vista="inicio";
    if (vista==="resultados") vista="normal";
  }
  if (vista !== "comunidad") cerrarHoja(false);
  if (vista !== "comunidad" && document.body.classList.contains("pub-hoja")) cerrarHoja();
  if (!listo) return;
  $("v2-nav").hidden = false; document.querySelectorAll("[data-v2]").forEach(b => { const active = b.dataset.v2 === mainRoute(vista); if(active) b.setAttribute("aria-current","page"); else b.removeAttribute("aria-current"); });
  const cambio = !$("v-" + vista) || $("v-" + vista).hidden;
  document.querySelectorAll(".menu-item").forEach(t => t.dataset.v === vista ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current"));
  Object.keys(SECCIONES).forEach(k => { const d = $("v-" + k); if (d) d.hidden = k !== vista; });
  $("v-reg").hidden = guestAccount || !["bot", "normal"].includes(vista);
  pintarShell();
  if (cambio) {
    [$("v-" + vista), $("sec-actual")].forEach(d => { d.classList.remove("vista-anim"); void d.offsetWidth; d.classList.add("vista-anim"); });
    window.scrollTo({ top: 0 });
  }
  if (vista === "hoy") cargarHoy();
  if (vista === "normal") bitacora.enter();
  if (vista === "bot") { cargarSenales(); pintarSuerte(); avisoRacha(); }
  if (vista === "comunidad") { cargarFeed(); ownStories.enter(); }
  if (vista === "perfil" && perfil?.social) social.enter();
  if (vista === "configuracion") pintarConfiguracion();
  if (!guestAccount) hzRefrescar();
  if (vista === "lineas") cargarLineas();
  if (vista === "conviene") cargarConviene();
  if (vista === "guru" || vista === "duelo") cargarGuru();
  if (vista === "archivo" && !arTotal && !arBusy) arBuscar(false);
  if (vista === "mate") { pintarMate(); if (mtTab === "parlay") mtParlay(); }
  if (vista === "melate") mlCargar();
  if (vista === "progol") pgCargar();
  if (vista === "juegos") cargarMascota();
  if (vista === "lol") cargarLol(); else { clearTimeout(lolTimer); }
  if (vista === "inicio") { pintarInicio(); preguntaMomio(); }
  if (vista === "tablas") cargarTablas();
  if (vista === "opiniones") cargarOpiniones();
  if (vista === "avisos") {
    if (document.documentElement.dataset.pushNexo === "1") pushCenter.enter();
    else if (!guestAccount) cargarAvisos();
  }
  if (vista === "admin") cargarAdmin();
  if (!guestAccount) registrarUso(vista);
  if (vista === "diseno") pintarDiseno();
  if (vista === "quiniela") cargarQuiniela();
  if (vista === "retos") cargarRetos();
  if (vista === "practica") cargarPractica();
  if (vista === "equipo") { pintarEquipo(); const fv = perfil && perfil.equipo_fav; if (fv && fv.ruta && fv.id) paginaEquipo($("eq-pagina"), fv.ruta, fv.id, false); else $("eq-pagina").innerHTML = ""; }
  $("v-reg").classList.toggle("vista-normal", vista === "normal");
  $("f-prob-wrap").hidden = vista !== "bot";
  $("ajustes").hidden = vista !== "bot";
  $("f-titulo").textContent = vista === "normal" ? "Nueva apuesta normal" : "Nueva apuesta del bot";
  $("f-sel").placeholder = vista === "normal" ? "Parlay América + Jaguars" : "Jaguars ganador";
  if (location.hash !== "#" + vista) history.replaceState(null, "", "#" + vista);
  confirmando = null;
  $("mov-form").hidden = true;
  render();
}
// ---- shell Nexo: ícono de sección, ruta padre, destino activo e indicador de la barra
const DESTINOS = { inicio: ["inicio", "Inicio"], hoy: ["deportes", "Deportes"], comunidad: ["comunidad", "Comunidad"], resultados: ["bitacora", "Bitácora"], perfil: ["perfil", "Perfil"] };
const SEC_ICONO = { configuracion: "ajustes", laboratorio: "laboratorio", melate: "esfera", progol: "balon", guru: "grafica", duelo: "barras", archivo: "calendario", tablas: "tabla",
  equipo: "escudo", diseno: "paleta", avisos: "campana", admin: "administrador", mate: "grafica", bot: "bitacora", normal: "bitacora", conviene: "check",
  lineas: "grafica", quiniela: "quiniela", retos: "reto", practica: "boleto", opiniones: "comunidad", lol: "trofeo", juegos: "trofeo" };
function iconoSvg(nombre, cls = "ico") {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), use = document.createElementNS(ns, "use");
  svg.setAttribute("class", cls); svg.setAttribute("aria-hidden", "true"); use.setAttribute("href", "#i-" + nombre); svg.append(use); return svg;
}
// Tarjeta de identidad en la página Perfil (datos propios; nada de cantidades)
// ---- Perfil: la pestaña abre directamente el perfil propio (portada, identidad, cifras y actividad)
let miPerfilUid = null, miPerfilDatos = null;
function fondoPortada(d) {
  const pr = d?.perfil || {}, eq = d?.equipo;
  if (pr.portada_foto && /^data:image\//.test(pr.portada_foto)) return `url("${pr.portada_foto}")`;
  if (pr.portada === "equipo" && eq && hexOk(eq.color)) return `linear-gradient(140deg, ${hexOk(eq.color)}, ${hexOk(eq.color2) || "#000"})`;
  if (PORTADAS[pr.portada]) return PORTADAS[pr.portada][1];
  return "";
}
async function pintarPerfilPagina() {
  const generacion = sesionGeneracion;
  const nombre = (perfil && perfil.nombre) || "Mi perfil", eq = perfil && perfil.equipo_fav;
  $("pf-tj-nom").textContent = nombre;
  const chip = $("pf-tj-eq"); chip.replaceChildren();
  if (eq && eq.nombre) { if (okUrl(eq.logo)) chip.append(imagen(eq.logo)); chip.append("Le va a " + eq.nombre); }
  else chip.append("Sin equipo favorito todavía");
  if (guestAccount) {
    const personal = perfil?.perfil_social;
    miPerfilDatos=null;miPerfilUid=null;ponerCara($("pf-tj-av"),personal,nombre);
    const portada = /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(personal?.portada || "") ? personal.portada : "";
    $("pf-tj-portada").style.backgroundImage=portada ? `url("${portada}")` : "";
    $("nx-perfil-identidad").classList.toggle("con-portada",Boolean(portada));
    for (const id of ["pf-tj-frase","pf-tj-bio","pf-tj-cifras","pf-tj-actividad"]) $(id).hidden=true;
    $("pf-tj-nota").textContent=perfil?.privado === false ? "Elegiste un perfil visible." : "Tu perfil es privado.";
    return;
  }
  let propio = null, detalle = null;
  try {
    const a = await cargarAvatares();
    const cuenta = Object.entries(a).find(([, persona]) => persona.yo);
    propio = cuenta?.[1] ?? null; miPerfilUid = cuenta?.[0] ?? null;
    if (miPerfilUid) detalle = await api("perfil_ver", { uid: miPerfilUid });
    if (detalle?.mio && detalle.foto) propio = { ...propio, foto: detalle.foto };
  } catch (e) {}
  if (generacion !== sesionGeneracion) return;
  miPerfilDatos = detalle?.mio ? detalle : null;
  ponerCara($("pf-tj-av"), propio, nombre);
  const pr = miPerfilDatos?.perfil || {}, st = miPerfilDatos?.stats || {};
  const portada = fondoPortada(miPerfilDatos);
  $("pf-tj-portada").style.backgroundImage = portada;
  $("nx-perfil-identidad").classList.toggle("con-portada", Boolean(portada));
  $("pf-tj-frase").textContent = pr.frase || ""; $("pf-tj-frase").hidden = !pr.frase;
  // con red social activa la biografía la muestra el resumen social; sin ella, la del perfil
  $("pf-tj-bio").textContent = pr.bio || ""; $("pf-tj-bio").hidden = !pr.bio || Boolean(perfil?.social);
  // cifras públicas de la Bitácora: sin cantidades de dinero (esas solo se muestran si la persona lo autoriza)
  const cifras = $("pf-tj-cifras"); cifras.replaceChildren();
  if (miPerfilDatos && (st.cerradas || st.ganadas || st.perdidas)) {
    const pct = st.ganadas + st.perdidas ? Math.round(st.ganadas / (st.ganadas + st.perdidas) * 100) + "%" : "—";
    [[String(st.cerradas || 0), "apuestas cerradas"], [pct, "acertadas"], [String(st.racha || 0), "racha actual"]]
      .forEach(([v, t]) => { const d = el("div"); d.append(el("dt", "", t), el("dd", "num", v)); cifras.append(d); });
  }
  cifras.hidden = !cifras.childElementCount;
  $("pf-tj-nota").textContent = pr.mostrar_dinero ? "Mostraste tus cantidades: los demás pueden verlas en tu perfil." : "Solo tú ves tus cantidades, salvo que decidas mostrarlas en Configuración.";
  pintarMuroPropio();
}
// actividad sin red social: los tickets del perfil, con la foto como protagonista (imágenes autorizadas, sin token en la URL)
function pintarMuroPropio() {
  const sec = $("pf-tj-actividad"), g = $("pf-tj-muro"), d = miPerfilDatos;
  sec.hidden = !d || Boolean(perfil?.social) || document.body.classList.contains("pf-ajeno");
  g.replaceChildren();
  if (!d) return;
  const lista = d.muro || [];
  if (!lista.length) g.append(el("p", "empty", "Sube tus tickets para presumirlos aquí: los ganados y los perdidos."));
  lista.slice(0, 12).forEach(t => {
    const b = el("button"); b.type = "button"; b.setAttribute("aria-label", "Ver ticket" + (t.texto ? ": " + t.texto : ""));
    showPostImage(b, t.id, token, { background: true, lazy: true });
    const r = t.apuesta && t.apuesta.resultado;
    if (r) b.append(el("span", "pf-muro-res " + r, r === "gana" ? "Ganó" : r === "pierde" ? "Perdió" : "Nula"));
    b.onclick = async () => { await abrirMiPerfil(); if (pfDatos?.mio) verTicket(t); };
    g.append(b);
  });
  const hb = $("pf-tj-historias"); hb.hidden = !d.historias; hb.textContent = `Ver mis historias (${d.historias || 0})`;
  hb.onclick = () => { const gi = hzGrupos.findIndex(x => x.l[0] && authorUid(x.l[0]) === d.uid); if (gi >= 0) verHistoria(gi); };
}
async function abrirMiPerfil({ editar = false } = {}) {
  let uid = miPerfilUid;
  if (!uid) { const a = await cargarAvatares(); uid = Object.entries(a).find(([, p]) => p.yo)?.[0]; }
  if (!uid) { estado("No se pudo cargar tu perfil. Intenta de nuevo."); return; }
  await abrirPerfil(uid);
  if (editar && pfDatos?.mio && !$("pf-editar").hidden) $("pf-editar").click();
}
function pintarConfiguracion() {
  $("cf-privacidad").hidden = $("cf-bloqueados").hidden = !perfil?.social;
  $("cf-editar").hidden=$("cf-cantidades").hidden=guestAccount;
  $("v-configuracion").querySelector('a[href="#avisos"]').hidden=guestAccount && !guestCommunity;
  void invitedBeta.config(guestAccount);
}
function pintarShell() {
  if (vista === "perfil" && token) pintarPerfilPagina();
  const destino = mainRoute(vista) || "inicio";
  document.body.dataset.vista = vista; document.body.dataset.destino = destino;
  $("sec-ico").replaceChildren(iconoSvg(SEC_ICONO[vista] || DESTINOS[destino][0]));
  $("sec-nombre").textContent = SECCIONES[vista][1];
  const padre = vista !== destino ? DESTINOS[destino][1] : "";
  $("sec-padre").textContent = padre; $("sec-padre").hidden = !padre;
  const orden = Object.keys(DESTINOS);
  $("v2-nav").style.setProperty("--nav-i", String(Math.max(0, orden.indexOf(destino))));
  document.querySelectorAll("#v2-nav [data-extra]").forEach(a => a.dataset.extra === vista ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}
// ---- menú lateral
function abrirMenu() {
  document.body.classList.add("menu-abierto");
  $("menu").setAttribute("aria-hidden", "false"); $("abrir-menu").setAttribute("aria-expanded", "true");
  setTimeout(() => (document.querySelector('.menu-item[aria-current="page"]') || $("cerrar-menu")).focus({ preventScroll: true }), 300);
}
function cerrarMenu() {
  document.body.classList.remove("menu-abierto");
  $("menu").setAttribute("aria-hidden", "true"); $("abrir-menu").setAttribute("aria-expanded", "false");
}
$("abrir-menu").addEventListener("click", abrirMenu);
$("cerrar-menu").addEventListener("click", cerrarMenu);
$("menu-fondo").addEventListener("click", cerrarMenu);
document.addEventListener("keydown", e => { if (e.key === "Escape") cerrarMenu(); });
document.querySelectorAll("#menu-items > *").forEach((x, i) => x.style.setProperty("--i", i));
// onda de color al tocar
document.addEventListener("pointerdown", e => {
  const b = e.target.closest(".menu-item, .q-picks button, .chip-op, .elige-lado button, button.primary");
  if (!b) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height), o = document.createElement("span");
  o.className = "ripple"; o.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  if (getComputedStyle(b).position === "static") b.style.position = "relative";
  b.style.overflow = "hidden"; b.append(o); setTimeout(() => o.remove(), 600);
});
document.querySelectorAll(".menu-item[data-v]").forEach(t => t.addEventListener("click", () => {
  irA(t.dataset.v); setTimeout(cerrarMenu, 120);
  if (t.dataset.ancla) setTimeout(() => { const a = $(t.dataset.ancla); if (a) a.scrollIntoView({ behavior: "smooth", block: "start" }); }, 600);
}));
document.querySelectorAll("a.menu-item").forEach(t => t.addEventListener("click", () => setTimeout(cerrarMenu, 120)));
// deslizar a la izquierda para cerrar
let toqueX = null;
$("menu").addEventListener("touchstart", e => { toqueX = e.touches[0].clientX; }, { passive: true });
$("menu").addEventListener("touchend", e => { if (toqueX != null && toqueX - e.changedTouches[0].clientX > 60) cerrarMenu(); toqueX = null; });
// deslizar desde el borde izquierdo para abrir
let bordeX = null;
document.addEventListener("touchstart", e => { bordeX = listo && e.touches[0].clientX < 22 ? e.touches[0].clientX : null; }, { passive: true });
document.addEventListener("touchend", e => { if (bordeX != null && e.changedTouches[0].clientX - bordeX > 70) abrirMenu(); bordeX = null; });
window.addEventListener("hashchange", () => irA(location.hash.slice(1)));
document.querySelectorAll("[data-v2]").forEach(b => b.addEventListener("click", () => { transition(() => irA(b.dataset.v2)); }));
document.querySelectorAll("[data-f]").forEach(b => b.addEventListener("click", () => {
  filtro = b.dataset.f;
  document.querySelectorAll("[data-f]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  render();
}));

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

function render() {
  pintarMovs();
  const de = c => apuestas.filter(b => b.cartera === c);
  const cerr = l => l.filter(b => b.resultado !== "pendiente");
  const pend = l => l.filter(b => b.resultado === "pendiente");
  const suma = (l, f) => l.reduce((s, b) => s + f(b), 0);

  // Banca bot
  const bot = de("bot"), bc = cerr(bot);
  const bg = suma(bc, ganancia), ba = suma(bc, b => b.monto), be = suma(bc, esperada);
  $("b-banca").textContent = fmt(bancaInicial + bg);
  $("b-gan").textContent = sign(bg); $("b-gan").className = clase(bg);
  $("b-rec").textContent = bc.filter(b => b.resultado === "gana").length + "–" + bc.filter(b => b.resultado === "pierde").length;
  $("b-roi").textContent = ba ? (bg / ba * 100).toFixed(1) + "%" : "—";
  $("b-esp").textContent = sign(be);
  $("b-juego").textContent = fmt(suma(pend(bot), b => b.monto));
  $("b-verdict").textContent = !bc.length ? "Aún no hay apuestas del bot cerradas. Evalúa el método después de unas 200."
    : bc.length < 200 ? `${bc.length} de 200 cerradas. Con tan pocas, la diferencia entre real (${sign(bg)}) y esperada (${sign(be)}) es sobre todo suerte.`
    : bg >= be * 0.5 ? `Con ${bc.length} apuestas, la ganancia real sigue a la esperada: el método funciona.`
    : `Con ${bc.length} apuestas, la ganancia real va muy debajo de la esperada: revisa cuotas y límites de las casas.`;
  dibujarBanca(bc);

  // Apuesta normal
  const nor = de("normal"), nc = cerr(nor);
  const ng = suma(nc, ganancia), na = suma(nc, b => b.monto);
  const premios = nc.filter(b => b.resultado === "gana").map(ganancia);
  $("n-res").textContent = sign(ng); $("n-res").className = "big " + clase(ng);
  $("n-apos").textContent = fmt(na);
  $("n-rec").textContent = nc.filter(b => b.resultado === "gana").length + "–" + nc.filter(b => b.resultado === "pierde").length;
  $("n-roi").textContent = na ? (ng / na * 100).toFixed(1) + "%" : "—";
  $("n-max").textContent = premios.length ? "+" + fmt(Math.max(...premios)) : "—";
  $("n-juego").textContent = fmt(suma(pend(nor), b => b.monto));
  // Límite semanal (lunes a domingo, hora de México): lo perdido en neto + lo que está en juego
  $("n-limite").hidden = !limiteSemanal;
  if (limiteSemanal) {
    const ahoraMx = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Mexico_City" }));
    const lunes = new Date(ahoraMx); lunes.setHours(0, 0, 0, 0); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
    const dif = ahoraMx.getTime() - Date.now();                // para comparar con fechas reales
    const desde = lunes.getTime() - dif;
    const netoSem = suma(nc.filter(b => (b.cerrada || 0) >= desde), ganancia);
    const riesgo = Math.max(0, -netoSem) + suma(pend(nor), b => b.monto);
    const pct = Math.min(100, riesgo / limiteSemanal * 100);
    $("n-limite").className = "limite" + (pct >= 100 ? " pasado" : pct >= 80 ? " cerca" : "");
    $("n-lim-txt").textContent = `${fmt(riesgo)} de ${fmt(limiteSemanal)}`;
    $("n-lim-barra").style.width = pct + "%";
    $("n-lim-nota").textContent = pct >= 100 ? "Te pasaste del tope de esta semana. El lunes se reinicia."
      : pct >= 80 ? "Estás cerca de tu tope semanal." : "Perdido en la semana + en juego. Se reinicia cada lunes.";
  }

  // Pendientes de la pestaña actual
  if (vista !== "resultados") {
    const lista = pend(vista === "normal" ? nor : bot);
    $("pend-n").textContent = lista.length ? lista.length + " abiertas" : "";
    if ($("salto-mis")) $("salto-mis").textContent = `Mis apuestas${lista.length ? " · " + lista.length : ""}`;
    pintarPendientes(lista);
  }

  // Resultados
  const todas = cerr(apuestas).filter(b => filtro === "todas" || b.cartera === filtro)
    .sort((a, b) => (b.cerrada || 0) - (a.cerrada || 0));
  $("r-w").textContent = todas.filter(b => b.resultado === "gana").length;
  $("r-l").textContent = todas.filter(b => b.resultado === "pierde").length;
  const rn = suma(todas, ganancia);
  $("r-net").textContent = sign(rn); $("r-net").className = clase(rn);
  pintarResultados(todas);
  pintarStats(todas);
}

function dibujarBanca(cerradas) {
  const orden = [...cerradas].sort((a, b) => (a.cerrada || 0) - (b.cerrada || 0));
  const pts = [bancaInicial]; let acc = bancaInicial;
  orden.forEach(b => { acc += ganancia(b); pts.push(acc); });
  const svg = $("spark"); svg.innerHTML = "";
  if (pts.length < 2) return;
  const mn = Math.min(...pts), mx = Math.max(...pts), r = mx - mn || 1;
  const xy = pts.map((v, i) => [i / (pts.length - 1) * 296 + 2, 52 - (v - mn) / r * 46]);
  const base = 52 - (bancaInicial - mn) / r * 46, ns = "http://www.w3.org/2000/svg";
  const mk = (tag, at) => { const e = document.createElementNS(ns, tag); Object.entries(at).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  svg.append(
    mk("line", { x1: 0, x2: 300, y1: base, y2: base, stroke: "rgba(255,255,255,.35)", "stroke-dasharray": "3 3", "vector-effect": "non-scaling-stroke" }),
    mk("path", { d: "M" + xy.map(p => p.join(",")).join(" L") + " L298,56 L2,56 Z", fill: "#ffffff", opacity: ".14" }),
    mk("polyline", { points: xy.map(p => p.join(",")).join(" "), fill: "none", stroke: "#ffffff", "stroke-width": 2.5, "vector-effect": "non-scaling-stroke" }));
}

function meta(b) {
  return [b.partido, b.casa, momioDoble(b.cuotaOrig || b.cuota), b.prob ? (b.prob * 100).toFixed(1) + "%" : "",
    b.cobro != null ? `💵 la cerraste: cobraste ${fmt(b.cobro)} de ${fmt(b.montoOrig || b.monto)} apostados` : ""]
    .filter(Boolean).join(" · ");
}

function imagen(src, cls = "") {
  const im = el("img", cls); im.src = src; im.alt = ""; im.loading = "lazy"; im.decoding = "async";
  im.onerror = () => im.remove(); return im;
}
function escudo(b, badge) {
  const e = el("div", "escudo");
  if (b.logo) e.append(imagen(b.logo));
  else e.append(el("span", "ini", (b.seleccion.trim()[0] || "?").toUpperCase()));
  if (badge) {
    const s = el("span", "badge " + badge, badge === "gana" ? "✓" : badge === "pierde" ? "✗" : "–");
    s.setAttribute("aria-label", { gana: "Ganada", pierde: "Perdida", nula: "Nula" }[badge]); e.append(s);
  }
  return e;
}
function chipLiga(b, extra = "") {
  const c = el("span", "chip-liga");
  if (b.ligaLogo) c.append(imagen(b.ligaLogo));
  c.append(document.createTextNode([b.liga, extra].filter(Boolean).join(" · ")));
  return c;
}
// Si no hay escudo, ofrece buscar el club más parecido y que el usuario elija
function botonClub(b, cont) {
  if (b.logo || /\b(parlay|parley|combinada|empate)\b|m[aá]s de|menos de/i.test(b.seleccion)) return;
  const bt = el("button", "club-q", "🔎 ¿Qué equipo es?"); bt.type = "button";
  bt.onclick = async () => {
    bt.disabled = true; bt.textContent = "Buscando…";
    try {
      const ops = await api("sugerir", { texto: `${b.seleccion} ${b.partido || ""}` });
      const caja = el("div", "club-ops");
      if (!ops.length) caja.append(el("span", "meta", "No encontré un club parecido en las ligas que sigo."));
      ops.forEach(o => {
        const op = el("button"); op.type = "button";
        if (o.logo) op.append(imagen(o.logo));
        op.append(document.createTextNode(`${o.nombre} · ${o.liga}`));
        op.onclick = async () => { op.disabled = true; await hacer("fijar_logo", { id: b.id, k: o.k }, "No se pudo guardar el escudo."); };
        caja.append(op);
      });
      bt.replaceWith(caja);
    } catch (e) { bt.disabled = false; bt.textContent = "🔎 ¿Qué equipo es?"; estado(e.message || "No se pudo buscar."); }
  };
  cont.append(bt);
}

function selConLogo(b, prefijo = "") {
  const caja = el("div", "sel-logo");
  if (b.logo) { const im = el("img"); im.src = b.logo; im.alt = ""; im.loading = "lazy"; im.onerror = () => im.remove(); caja.append(im); }
  caja.append(el("div", "sel", prefijo + b.seleccion));
  return caja;
}

function pintarPendientes(lista) {
  const cont = $("pend"); cont.innerHTML = "";
  if (!lista.length) {
    cont.append(el("p", "empty", vista === "normal"
      ? "No tienes registros personales pendientes."
      : "No hay registros pendientes de las señales."));
    return;
  }
  lista.forEach(b => {
    const card = el("div", "bet");
    const top = el("div", "bet-top"), izq = el("div", "fila-sel"), der = el("div", "amt");
    const txt = el("div");
    if (b.liga) txt.append(chipLiga(b));
    txt.append(el("div", "sel", b.seleccion), el("div", "meta", meta(b)));
    botonClub(b, txt);
    izq.append(escudo(b), txt);
    if (b.marcador) txt.append(el("div", "marcador", "🏁 " + b.marcador));
    der.append(el("div", "num", fmt(b.monto)), el("div", "meta", "cobra " + fmt(b.monto * b.cuota)));
    top.append(izq, der); card.append(top);
    const act = el("div", "actions bitacora-escritura");
    if (cobrando === b.id) {
      const inp = el("input"); inp.inputMode = "decimal"; inp.placeholder = "¿Cuánto te pagaron? $"; inp.className = "co-inp";
      const ok = el("button", "primary", "Guardar"); ok.type = "button";
      const no = el("button", "", "Cancelar"); no.type = "button"; no.onclick = () => { cobrando = null; render(); };
      const prev = el("span", "meta co-prev", `Si pegaba cobrabas ${fmt(b.monto * b.cuota)}`);
      const tope = b.monto * b.cuota;
      inp.oninput = () => { const v = parseFloat(inp.value);
        prev.classList.toggle("neg", v > tope + 0.01);
        prev.textContent = v > tope + 0.01 ? `⚠️ No puede ser más de ${fmt(tope)}: es lo máximo que pagaba si ganaba.`
          : v >= 0 ? `Resultado: ${sign(v - b.monto)} (${v >= b.monto ? "ganancia" : "pérdida"} contra ${fmt(b.monto)} apostados)` : `Si pegaba cobrabas ${fmt(tope)}`; };
      ok.onclick = async () => { const v = parseFloat(inp.value); if (!(v >= 0) || v > tope + 0.01) { inp.oninput(); inp.focus(); return; } ok.disabled = true;
        cobrando = null; const r = await hacer("cashout", { id: b.id, cobro: v }, "No se pudo guardar el cierre.");
        if (!r) { cobrando = b.id; render(); } };
      const caja = el("div", "co-caja"); caja.append(el("b", "", "💵 Cerraste antes de que terminara"), inp, prev); act.append(caja, ok, no);
      setTimeout(() => inp.focus(), 50);
    } else if (confirmando === b.id) {
      const si = el("button", "btn-loss", "Sí, borrar"); si.type = "button"; si.onclick = () => borrar(b.id);
      const no = el("button", "", "Cancelar"); no.type = "button"; no.onclick = () => { confirmando = null; render(); };
      act.append(el("span", "meta", "¿Borrar esta apuesta?"), si, no);
    } else {
      [["gana", "✓ Ganó", "btn-win"], ["pierde", "✗ Perdió", "btn-loss"], ["nula", "Nula", ""]].forEach(([r, t, c]) => {
        const bt = el("button", c, t); bt.type = "button"; bt.onclick = () => cerrar(b.id, r); act.append(bt);
      });
      const co = el("button", "", "💵 La cerré"); co.type = "button"; co.title = "La cerraste (cash out) antes de que terminara el partido";
      co.onclick = () => { cobrando = b.id; confirmando = null; render(); }; act.append(co);
      const sh = el("button", "", "📸 A mi historia"); sh.type = "button"; sh.title = "Subirla a tu historia de 24 h para que el grupo vea qué estás apostando";
      sh.onclick = () => compartirApuesta(b); act.append(sh);
      const del = el("button", "", "Borrar"); del.type = "button"; del.onclick = () => { confirmando = b.id; render(); };
      act.append(del);
    }
    card.append(act); cont.append(card);
  });
}

function agrupar(lista, clave) {
  const g = new Map();
  lista.filter(b => b.resultado !== "nula").forEach(b => {
    const k = clave(b) || "Sin dato";
    const x = g.get(k) || { nombre: k, logo: "", w: 0, l: 0, apostado: 0, neto: 0 };
    if (!x.logo && b.ligaLogo && clave === porLiga) x.logo = b.ligaLogo;
    if (b.resultado === "gana") x.w++; else x.l++;
    x.apostado += b.monto; x.neto += ganancia(b);
    g.set(k, x);
  });
  return [...g.values()].sort((a, b) => b.neto - a.neto);
}
const porLiga = b => b.liga, porCasa = b => b.casa;
function pintarStats(lista) {
  [["por-liga", porLiga], ["por-casa", porCasa]].forEach(([id, f]) => {
    const grupos = agrupar(lista, f), cont = $(id);
    cont.innerHTML = "";
    $(id + "-sec").hidden = grupos.length < 1 || lista.length < 2;
    grupos.forEach(x => {
      const fila = el("div", "stat-fila");
      if (x.logo) fila.append(imagen(x.logo)); else fila.append(el("span", "ini-liga", id === "por-casa" ? "🏦" : "🏟️"));
      fila.append(el("span", "nombre", x.nombre), el("span", "rec num", `${x.w}–${x.l}`));
      const neto = el("span", "neto " + clase(x.neto), sign(x.neto));
      neto.append(el("small", "", x.apostado ? "ROI " + (x.neto / x.apostado * 100).toFixed(0) + "%" : ""));
      fila.append(neto);
      const barra = el("span", "barra"), i = el("i");
      i.style.width = (x.w + x.l ? Math.round(x.w / (x.w + x.l) * 100) : 0) + "%";
      barra.title = "Porcentaje de ganadas"; barra.append(i); fila.append(barra);
      cont.append(fila);
    });
  });
}

function pintarResultados(lista) {
  const cont = $("res"); cont.innerHTML = "";
  if (!lista.length) { cont.append(el("p", "empty", "Aquí aparecen tus apuestas ya cerradas: ✓ las ganadas y ✗ las perdidas.")); return; }
  lista.forEach(b => {
    const row = el("div", "res " + b.resultado);
    const mid = el("div", "fila-sel"), txt = el("div");
    txt.append(el("div", "tag " + b.cartera, (b.cartera === "bot" ? "🤖 Bot" : "🎲 Normal") + " · " + fecha(b.cerrada)));
    if (b.liga) txt.append(chipLiga(b));
    txt.append(el("div", "sel", b.seleccion), el("div", "meta", meta(b)));
    botonClub(b, txt);
    mid.append(escudo(b, b.resultado), txt);
    if (b.marcador) txt.append(el("div", "marcador", "🏁 " + b.marcador));
    const g = ganancia(b), der = el("div", "amt");
    if (b.cobro != null) {
      der.append(el("div", clase(g), g === 0 ? "±$0" : sign(g)), el("div", "meta", "💵 cerrada"));
    } else der.append(el("div", clase(g), b.resultado === "nula" ? "Nula" : sign(g)), el("div", "meta", "apostó " + fmt(b.monto)));
    const re = el("button", "", "Reabrir"); re.type = "button"; re.style.cssText = "padding:4px 8px;font-size:.75rem;margin-top:4px";
    re.onclick = () => cerrar(b.id, "pendiente");
    const sh = el("button", "", "📸"); sh.type = "button"; sh.title = "Subirla a tu historia"; sh.setAttribute("aria-label", "Subirla a tu historia");
    sh.style.cssText = "padding:4px 8px;font-size:.75rem;margin-top:4px;margin-left:4px"; sh.onclick = () => compartirApuesta(b);
    der.append(re, sh);
    row.append(mid, der); cont.append(row);
  });
}

// ---------------------------------------------------------------- Excel
function cargarScript(src) {
  return new Promise((ok, mal) => {
    if (window.XLSX) return ok();
    const sc = document.createElement("script"); sc.src = src; sc.onload = ok; sc.onerror = () => mal(new Error("No se pudo cargar el generador de Excel."));
    document.head.append(sc);
  });
}
$("excel").addEventListener("click", async () => {
  const bt = $("excel"); bt.disabled = true; bt.textContent = "Preparando…";
  try {
    await cargarScript("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js");
    const res = { gana: "Ganó", pierde: "Perdió", nula: "Nula", pendiente: "Pendiente" };
    const filas = [...apuestas].sort((a, b) => a.creada - b.creada).map(b => ({
      "Fecha": new Date(b.creada).toLocaleString("es-MX"), "Tipo": b.cartera === "bot" ? "Bot" : "Normal",
      "Liga": b.liga, "Partido": b.partido, "Selección": b.seleccion, "Casa": b.casa,
      "Momio": soloAmericano(b.cuota), "Cuota decimal": Number(b.cuota.toFixed(3)), "Monto": b.monto,
      "% del bot": b.prob ? Number((b.prob * 100).toFixed(1)) : "", "Resultado": res[b.resultado] || b.resultado,
      "Ganancia": b.resultado === "pendiente" ? "" : Number(ganancia(b).toFixed(2)), "Marcador": b.marcador,
      "Cerrada": b.cerrada ? new Date(b.cerrada).toLocaleString("es-MX") : "" }));
    const cerradas = apuestas.filter(b => b.resultado !== "pendiente");
    const resumenDe = (l, nombre) => {
      const ap = l.reduce((x, b) => x + b.monto, 0), g = l.reduce((x, b) => x + ganancia(b), 0);
      return { "Tipo": nombre, "Apuestas": l.length, "Ganadas": l.filter(b => b.resultado === "gana").length,
        "Perdidas": l.filter(b => b.resultado === "pierde").length, "Apostado": Number(ap.toFixed(2)),
        "Ganancia": Number(g.toFixed(2)), "ROI %": ap ? Number((g / ap * 100).toFixed(1)) : 0 };
    };
    const resumen = [resumenDe(cerradas.filter(b => b.cartera === "bot"), "Bot"),
      resumenDe(cerradas.filter(b => b.cartera !== "bot"), "Normal"), resumenDe(cerradas, "Total")];
    const libro = XLSX.utils.book_new();
    const h1 = XLSX.utils.json_to_sheet(filas);
    h1["!cols"] = [18, 8, 14, 24, 26, 10, 8, 10, 8, 9, 10, 10, 22, 18].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(libro, h1, "Apuestas");
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(resumen), "Resumen");
    XLSX.writeFile(libro, `bitacora-apuestas-${new Date().toISOString().slice(0, 10)}.xlsx`);
  } catch (e) { estado(e.message || "No se pudo generar el Excel."); }
  bt.disabled = false; bt.textContent = "⬇️ Descargar mi historial en Excel";
});

// ---------------------------------------------------------------- acciones
async function cerrar(id, resultado) { await hacer("cerrar", { id, resultado }, "No se pudo guardar el resultado."); }
async function borrar(id) { confirmando = null; await hacer("borrar", { id }, "No se pudo borrar."); }

let limConfirma = null, paTocado = false;
// ¿Apuesta sencilla a ganador? (las que tienen pago anticipado en Caliente/Draftea)
const esML = (t) => !!t && !/\b(m[aá]s de|menos de|over|under|empate|draw|ambos|btts|h[aá]ndicap|handicap|spread|total|parlay|parley)\b/i.test(t) && !/\s\+\s/.test(t) && !/[+-]\d+(\.\d+)?\s*(pts|puntos|goles|carreras)?\s*$/.test(t);
function sugerirPA() { if (!paTocado) $("f-pa").checked = esML($("f-sel").value.trim()) && /caliente|draftea/i.test($("f-casa").value); }
$("f-pa").addEventListener("change", () => (paTocado = true));
$("f-sel").addEventListener("input", sugerirPA);
$("f-casa").addEventListener("change", sugerirPA);
let minConfirma = null, fEstado = "";
function ponerEstado(r) {
  fEstado = r || "";
  document.querySelectorAll("#f-estado [data-r]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.r === fEstado)));
  $("f-btn").textContent = fEstado ? "Guardar apuesta ya terminada" : "Guardar apuesta";
}
document.querySelectorAll("#f-estado [data-r]").forEach(b => b.addEventListener("click", () => ponerEstado(b.dataset.r)));
function vistaPrevia() {
  sugerirPA();
  const c = aDecimal($("f-cuota").value), p = parseFloat($("f-prob").value) / 100, m = parseFloat($("f-monto").value);
  let t = "";
  if (c) t = `Momio ${momioDoble(c)}`;
  if (c && m > 0) t += ` · si gana cobras ${fmt(m * c)} (${sign(m * (c - 1))})`;
  if (vista === "bot" && c && p > 0 && p < 1) {
    const ev = p * c - 1;
    t += ` · valor ${ev >= 0 ? "+" : ""}${(ev * 100).toFixed(1)}%` + (ev < 0.03 ? `\n⚠️ Abajo del mínimo: el bot pedía ${aAmericano(1.03 / p)} o más. A la larga esta apuesta pierde dinero.` : " ✅ con valor");
  }
  const lim = m > 0 ? avisoLimites(m) : "";
  if (lim) t += (t ? "\n" : "") + lim;
  $("f-prev").textContent = t;
}
["f-cuota", "f-prob", "f-monto"].forEach(id => $(id).addEventListener("input", vistaPrevia));

$("f").addEventListener("submit", async e => {
  e.preventDefault();
  const cuota = aDecimal($("f-cuota").value), monto = parseFloat($("f-monto").value);
  const probTxt = vista === "bot" ? $("f-prob").value.trim() : "";
  const prob = probTxt ? parseFloat(probTxt) / 100 : null;
  if (!cuota) { estado("El momio no es válido. Escríbelo como +175, -150 o 2.75."); return; }
  if (!(monto > 0)) { estado("Escribe un monto mayor a cero."); return; }
  if (prob !== null && !(prob > 0 && prob < 1)) { estado("El % del bot debe estar entre 0 y 100."); return; }
  if (!fEstado && prob && cuota * prob < 1.03 && minConfirma !== prob + "|" + cuota) {
    minConfirma = prob + "|" + cuota;
    estado(`⚠️ Te pagan ${aAmericano(cuota)} y el mínimo era ${aAmericano(1.03 / prob)}: a la larga pierde dinero. Si aun así la jugaste, toca Guardar otra vez.`); return;
  }
  minConfirma = null;
  const lim = fEstado ? "" : avisoLimites(monto);           // una apuesta que ya terminó no cuenta contra tu límite de hoy
  if (lim && limConfirma !== monto + "|" + cuota) { limConfirma = monto + "|" + cuota; estado(lim + ". Si aun así quieres guardarla, toca Guardar otra vez."); return; }
  limConfirma = null;
  estado(""); $("f-btn").disabled = true;
  const datosAp = { cartera: vista === "normal" ? "libre" : "bot", partido: $("f-partido").value.trim(),
    seleccion: $("f-sel").value.trim(), casa: $("f-casa").value, cuota, prob, monto, anticipado: $("f-pa").checked };
  let ok;
  if (fEstado) {          // apuesta que ya terminó: se guarda y se califica de una vez (así cuadra tu banca)
    try { const a = await api("registrar", datosAp); if (a && a.id) await api("cerrar", { id: a.id, resultado: fEstado }); await cargar(); ok = true; }
    catch (err) { err.auth ? mostrarLogin(err.message) : estado(err.message || "No se pudo guardar la apuesta."); ok = false; }
  } else ok = await hacer("registrar", datosAp, "No se pudo guardar la apuesta.");
  if (ok) {
    const res = fEstado;
    ["f-partido", "f-sel", "f-cuota", "f-prob"].forEach(id => $(id).value = ""); $("f-prev").textContent = ""; paTocado = false; ponerEstado("");
    if (res) { estado(res === "gana" ? "✅ Guardada como ganada: ya cuenta en tu banca." : res === "pierde" ? "❌ Guardada como perdida: ya cuenta en tu banca." : "Guardada como nula."); setTimeout(() => estado(""), 3500); }
    siguienteDeCola();
  }
  $("f-btn").disabled = false;
});

$("cfg").addEventListener("submit", async e => {
  e.preventDefault();
  const v = parseFloat($("cfg-banca").value);
  if (!(v > 0)) return;
  await hacer("banca", { valor: v }, "No se pudo guardar la banca inicial.");
});

$("refrescar").addEventListener("click", cargar);
// ↻ también vuelve a bajar Melate y las quinielas si estás en esas secciones
$("refrescar").addEventListener("click", () => {
  const r = $("refrescar"); r.classList.remove("girando"); void r.offsetWidth; r.classList.add("girando");
  for (const k in mlCache) mlCache[k]._t = 0;
  if (!$("v-melate").hidden) mlCargar();
  if (!$("v-progol").hidden) { pgDatos = null; pgCargar(); }
});
document.addEventListener("visibilitychange", () => { if (!document.hidden && listo) cargar(); });
// al volver a la app se revisa si ya hay sorteo o quiniela nueva (sin borrar lo que ves si no hay internet)
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !listo) return;
  if (!$("v-melate").hidden) mlCargar();
  if (!$("v-progol").hidden) pgCargar();
});

$("menu-salir").addEventListener("click", () => $("salir").click());
$("salir").addEventListener("click", async () => {
  const previous = token, dispositivo = pushCenter.detach();
  salirLocal();
  mostrarLogin("Cerraste sesión en este navegador.");
  $("l-btn").disabled = $("r-btn").disabled = true;
  let endpoint;
  if (previous === "nexo-cookie") {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const subscription = await reg?.pushManager?.getSubscription();
      if (subscription) {
        endpoint = subscription.endpoint;
        await subscription.unsubscribe();
      }
    } catch {}
  }
  try { await webRequest("salir", { token: previous, datos: { endpoint: dispositivo ? undefined : endpoint, dispositivo } }); }
  catch { if (!token) estado("Cerraste sesión en este navegador. El servidor no confirmó la revocación."); }
  finally { $("l-btn").disabled = $("r-btn").disabled = false; }
});

// ---------------------------------------------------------------- instalar como app
registerPwa($("nexo-update"));
mountLiquid();
let promptInstalar = null;
const yaInstalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ocultoInst = () => { try { return localStorage.getItem("inst-no") === "1"; } catch (e) { return false; } };
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault(); promptInstalar = e;
  if (!yaInstalada() && !ocultoInst()) $("instalar").hidden = false;
});
// iPhone no tiene botón de instalar: se explica cómo hacerlo desde Safari
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !yaInstalada() && !ocultoInst()) {
  $("inst-txt").textContent = "📲 Para tenerla como app: toca Compartir ⬆️ y luego “Agregar a inicio”.";
  $("inst-si").hidden = true; $("instalar").hidden = false;
}
$("inst-si").addEventListener("click", async () => {
  if (!promptInstalar) return;
  promptInstalar.prompt();
  await promptInstalar.userChoice.catch(() => {});
  promptInstalar = null; $("instalar").hidden = true;
});
$("inst-no").addEventListener("click", () => { $("instalar").hidden = true; try { localStorage.setItem("inst-no", "1"); } catch (e) {} });
window.addEventListener("appinstalled", () => { $("instalar").hidden = true; });

// ---------------------------------------------------------------- hoy (marcadores en vivo)
$("partidos-publicos").addEventListener("toggle", async event => {
  if (!event.currentTarget.open) return;
  const container = $("marcadores-publicos");
  container.replaceChildren(el("p", "hint", "Cargando marcadores…"));
  try {
    const { partidos = [] } = await sportsData("/api/hoy?fecha=" + fechaDia(0), 45000);
    const items = relevantGames(partidos);
    container.replaceChildren(...items.map(game => el("p", "ini-fila",
      game.visita.nombre + " – " + game.local.nombre + " · "
      + (game.estado === "pre" ? new Date(game.inicio).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })
        : game.visita.marcador + " : " + game.local.marcador))));
    if (!items.length) container.append(el("p", "hint", "No hay partidos disponibles para hoy."));
  } catch {
    container.replaceChildren(el("p", "hint", "No se pudieron cargar los marcadores. Vuelve a abrir esta sección para reintentar."));
  }
});
let hoyDia = 0, hoyFiltro = "todos", hoyTimer = null, hoyDatos = [];
// Llave del logo para reconocer equipos aunque ESPN use otra ruta (p. ej. .../nfl/500/scoreboard/ari.png)
const llaveLogo = u => { const m = String(u || "").match(/teamlogos\/([a-z]+)\/.*?([^/]+)\.png/i); return m ? m[1] + "/" + m[2].toLowerCase() : ""; };
function fechaDia(d) {
  const f = new Date(Date.now() + d * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(f).replace(/-/g, "");
}
let hoySub = "partidos";
function verSub(v) {
  hoySub = v;
  document.querySelectorAll("[data-s]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.s === v)));
  const noticias = v === "noticias";
  $("lo-mas").hidden = !noticias;
  ["hoy-controles", "hoy-act", "hoy"].forEach(id => $(id).hidden = noticias);
  if (noticias) cargarNoticias();
}
document.querySelectorAll("[data-s]").forEach(b => b.addEventListener("click", () => verSub(b.dataset.s)));
let notasCargadas = 0;
async function cargarNoticias() {
  if (Date.now() - notasCargadas < 30 * 60000) return;          // a lo mucho cada 30 min
  notasCargadas = Date.now();
  try {
    const j = await sportsData("/api/noticias", 30 * 60000);
    const notas = $("notas"), datos = $("datos"); notas.innerHTML = ""; datos.innerHTML = "";
    (j.noticias || []).forEach(n => {
      if (!/^https:\/\//.test(n.link || "")) return;
      const a = el("a", "nota"); a.href = n.link; a.target = "_blank"; a.rel = "noopener noreferrer";
      a.append(n.imagen && /^https:\/\//.test(n.imagen) ? imagen(n.imagen) : el("span", "sin-img", "📰"));
      const t = el("div"); t.append(el("b", "", n.titulo), el("small", "", `${n.liga} · ${hace(Date.parse(n.publicada))}`));
      a.append(t); notas.append(a);
    });
    (j.datos || []).forEach(d => {
      const c = el("div", "dato"), ic = el("div", "ico-dato");
      if (d.logo && /^https:\/\//.test(d.logo)) { ic.append(imagen(d.logo), el("span", "", d.icono)); } else ic.textContent = d.icono;
      c.append(ic, el("div", "", d.texto)); datos.append(c);
    });
    $("datos-tit").hidden = !(j.datos || []).length;
    if (!(j.noticias || []).length) notas.append(el("p", "empty", "Por ahora no hay noticias nuevas de tus ligas."));
  } catch (e) { notasCargadas = 0; }
}

async function cargarHoy() {
  clearTimeout(hoyTimer);
  try {
    const date = fechaDia(hoyDia);
    const j = await sportsData("/api/hoy?fecha=" + date, 45000);
    if (date !== fechaDia(hoyDia) || vista !== "hoy") return;
    hoyDatos = j.partidos || [];
    $("hoy-act").textContent = "Marcadores de ESPN · actualizado " + new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
    pintarHoy();
  } catch (e) { $("hoy-act").textContent = "No se pudieron leer los marcadores. Se reintenta en un minuto."; }
  if (vista === "hoy" && !document.hidden) hoyTimer = setTimeout(cargarHoy, 60000);
}
function pintarHoy() {
  const cont = $("hoy"); cont.innerHTML = "";
  const mias = apuestas.filter(b => b.resultado === "pendiente" && b.logo);
  const mio = p => mias.filter(b => [p.local.logo, p.visita.logo].some(l => l && llaveLogo(l) === llaveLogo(b.logo)));
  const lista = hoyDatos.filter(p => hoyFiltro === "todos" || mio(p).length);
  if (!lista.length) {
    cont.append(el("p", "empty", hoyFiltro === "mios" ? "Ninguna de tus apuestas pendientes juega este día." : "No hay partidos de tus ligas este día."));
    return;
  }
  let liga = null;
  lista.forEach(p => {
    if (p.liga !== liga) {
      liga = p.liga;
      const cab = el("div", "liga-cab");
      if (p.ligaLogo) cab.append(imagen(p.ligaLogo));
      cab.append(document.createTextNode(p.liga)); cont.append(cab);
    }
    const yo = mio(p), card = el("div", "juego" + (yo.length ? " mio" : ""));
    card.style.cursor = "pointer"; card.title = "Ver ficha del partido"; card.onclick = () => { abrirModalFicha("Partido"); abrirFicha(p.ruta, p.id); };
    [p.visita, p.local].forEach(t => {
      const res = p.estado === "post" ? (t.ganador ? " gano" : " perdio") : "";
      const fila = el("div", "eq" + res);
      fila.append(t.logo ? imagen(t.logo) : el("span", "ini-liga", "•"), el("span", "n", t.nombre),
        el("span", "num", p.estado === "pre" ? "" : String(t.marcador ?? "")));
      card.append(fila);
    });
    const est = el("div", "estado");
    if (p.estado === "in") est.append(el("span", "vivo", "EN VIVO · " + p.detalle));
    else if (p.estado === "post") est.append(el("span", "", "Final"));
    else est.append(el("span", "", new Date(p.inicio).toLocaleString("es-MX", { weekday: "short", hour: "2-digit", minute: "2-digit" })));
    card.append(est);
    yo.forEach(b => card.append(el("div", "tu-apuesta", `Tu apuesta: ${b.seleccion} ${aAmericano(b.cuota)} · ${fmt(b.monto)}`)));
    cont.append(card);
  });
}
document.querySelectorAll(".dia button").forEach(bt => bt.addEventListener("click", () => {
  hoyDia = Number(bt.dataset.d);
  document.querySelectorAll(".dia button").forEach(x => x.setAttribute("aria-pressed", String(x === bt)));
  $("hoy").innerHTML = ""; $("hoy-act").textContent = "Cargando…"; cargarHoy();
}));
document.querySelectorAll("[data-h]").forEach(bt => bt.addEventListener("click", () => {
  hoyFiltro = bt.dataset.h;
  document.querySelectorAll("[data-h]").forEach(x => x.setAttribute("aria-pressed", String(x === bt)));
  pintarHoy();
}));
document.addEventListener("visibilitychange", () => { if (!document.hidden && vista === "hoy" && listo) cargarHoy(); });

// ---------------------------------------------------------------- comunidad
let fotoData = null, feedTimer = null;
const hace = t => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`;
};
const quedan = t => { const h = Math.max(0, Math.round((t - Date.now()) / 3600000)); return h < 1 ? "se borra pronto" : `se borra en ${h} h`; };

async function cargarFeed() {
  if (!token) return;
  if (perfil?.publicaciones_permanentes) permanentPosts.open();
  if (guestAccount) return;
  await cargarAvatares();
  try { pintarFeed(await api("feed")); }
  catch (e) { if (e.auth) mostrarLogin(e.message); else estado(e.message || "No se pudo cargar la comunidad."); }
  clearTimeout(feedTimer);
  if (vista === "comunidad" && !document.hidden) feedTimer = setTimeout(cargarFeed, 30000);
}
// ================= 🎱 MELATE A PRUEBA =================
// Datos oficiales (api/melate.js). Cada teoría arma una combinación SOLO con lo que se sabía antes de cada sorteo,
// y la comparamos con lo que salió de verdad. Si las teorías sirvieran, le ganarían al azar. Spoiler: no.
let mlJuego = "melate", mlTab = "numeros", mlCache = {}, mlD = null, mlSel = [], mlRed = [], mlPer = 0;
const ML_PER = { 0: "toda la historia", 1: "el último mes", 6: "los últimos 6 meses", 12: "el último año", 24: "los últimos 2 años", 60: "los últimos 5 años" };
function mlFiltrar() {
  if (!mlPer) return mlD.sorteos;
  const ult = new Date(mlD.sorteos[mlD.sorteos.length - 1][1] + "T12:00:00"); ult.setMonth(ult.getMonth() - mlPer);
  const corte = ult.toISOString().slice(0, 10);
  return mlD.sorteos.filter(x => x[1] > corte);
}
$("ml-per-sel").addEventListener("change", () => { mlPer = Number($("ml-per-sel").value); mlPintar(); });
const mlC = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); };
const mlP = (n, k) => mlC(6, k) * mlC(n - 6, 6 - k) / mlC(n, 6);          // prob. de k aciertos con un boleto
const mlColor = x => ["#ffd23f", "#7fc8ff", "#ff9a8a", "#9be7a6", "#c9a7ff", "#ffb86b"][Math.floor((x - 1) / 10) % 6];
function mlBolas(nums, o = {}) {
  const d = el("div", "ml-bolas");
  nums.forEach(x => { const b = el("span", "ml-bola" + (o.chica ? " chica" : "") + (o.marcar && o.marcar.includes(x) ? " ok" : ""), String(x)); b.style.setProperty("--bc", mlColor(x)); d.append(b); });
  if (o.adic) { const b = el("span", "ml-bola adic" + (o.chica ? " chica" : ""), String(o.adic)); b.title = "Número adicional"; d.append(b); }
  return d;
}
function mlRng(sem) { let a = sem >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function mlAzar(n, r) { const s = new Set(); while (s.size < 6) s.add(1 + Math.floor(r() * n)); return [...s].sort((a, b) => a - b); }
// estado acumulado hasta el sorteo i (sin incluirlo)
function mlEstado(sorteos, n, hasta, ventana = 50) {
  const f = new Array(n + 1).fill(0), ult = new Array(n + 1).fill(-1), rec = new Array(n + 1).fill(0);
  for (let i = 0; i < hasta; i++) { const d = sorteos[i]; for (let k = 2; k < 8; k++) { f[d[k]]++; ult[d[k]] = i; if (i >= hasta - ventana) rec[d[k]]++; } }
  return { f, ult, rec, t: hasta };
}
const mlTop = (n, val, cuantos = 6, menor = false) => Array.from({ length: n }, (_, i) => i + 1)
  .sort((a, b) => menor ? (val(a) - val(b)) || (a - b) : (val(b) - val(a)) || (a - b)).slice(0, cuantos);
// rangos "típicos" de los patrones (calculados con 20 mil combinaciones al azar)
function mlTipico(n) {
  const r = mlRng(7), sumas = [];
  for (let i = 0; i < 20000; i++) sumas.push(mlAzar(n, r).reduce((a, b) => a + b, 0));
  sumas.sort((a, b) => a - b);
  return { s1: sumas[5000], s3: sumas[15000] };
}
function mlPatronOk(c, n, tip) {
  const pares = c.filter(x => x % 2 === 0).length, bajos = c.filter(x => x <= n / 2).length, suma = c.reduce((a, b) => a + b, 0);
  const cons = c.filter((x, i) => i && x - c[i - 1] === 1).length;
  return pares >= 2 && pares <= 4 && bajos >= 2 && bajos <= 4 && suma >= tip.s1 && suma <= tip.s3 && cons <= 1;
}
const ML_ESTRATEGIAS = {
  calientes: ["🔥 Calientes", "Los 6 que más han salido en toda la historia"],
  recientes: ["📈 Tendencia", "Los 6 que más han salido en los últimos 50 sorteos"],
  frios: ["🧊 Fríos", "Los 6 que menos han salido"],
  atrasados: ["⏳ Atrasados", "Los 6 que llevan más sorteos sin salir"],
  patron: ["🧩 Patrón típico", "Al azar, pero con pares/nones, bajos/altos y suma 'normales'"],
  azar: ["🎲 Al azar", "Seis números cualquiera (el 'rápido' de la lotería)"],
};
function mlCombo(clave, e, n, r, tip) {
  if (clave === "calientes") return mlTop(n, x => e.f[x]).sort((a, b) => a - b);
  if (clave === "recientes") return mlTop(n, x => e.rec[x] * 1000 + e.f[x]).sort((a, b) => a - b);
  if (clave === "frios") return mlTop(n, x => e.f[x], 6, true).sort((a, b) => a - b);
  if (clave === "atrasados") return mlTop(n, x => e.t - e.ult[x]).sort((a, b) => a - b);
  if (clave === "patron") { for (let i = 0; i < 400; i++) { const c = mlAzar(n, r); if (mlPatronOk(c, n, tip)) return c; } return mlAzar(n, r); }
  return mlAzar(n, r);
}
async function mlCargar() {
  const juego = mlJuego;
  const panel = $("ml-panel");
  let datos = mlCache[juego];
  if (!datos || Date.now() - datos._t > 600000) {
    if (!datos) panel.replaceChildren(el("p", "hint", "Cargando resultados oficiales…"));
    try {
      const respuesta = await fetch("/api/melate?juego=" + juego + "&t=" + Math.floor(Date.now() / 300000));
      const json = await respuesta.json();
      if (!respuesta.ok) throw new Error(json.error);
      if (!Number.isInteger(json.n) || json.n < 6 || !Array.isArray(json.sorteos) || !json.sorteos.length) {
        throw new Error("La fuente aún no tiene resultados para este juego.");
      }
      json._t = Date.now();
      datos = mlCache[juego] = json;
    } catch (error) {
      if (!datos && mlJuego === juego) {
        $("ml-ultimo").replaceChildren();
        panel.replaceChildren(el("p", "empty", error.message || "No se pudieron cargar los resultados."));
      }
    }
  }
  if (mlJuego !== juego || !datos) return;
  mlD = datos;
  mlD.tip ||= mlTipico(mlD.n);
  mlD.e ||= mlEstado(mlD.sorteos, mlD.n, mlD.sorteos.length);
  mlSel = mlSel.filter(x => x <= mlD.n);
  mlRed = mlRed.filter(x => x <= mlD.n);
  mlPintarUltimo();
  mlPintar();
}
document.querySelectorAll("#ml-juegos [data-j]").forEach(b => b.addEventListener("click", () => {
  mlJuego = b.dataset.j; document.querySelectorAll("#ml-juegos [data-j]").forEach(x => x.setAttribute("aria-selected", String(x === b))); mlCargar();
}));
document.querySelectorAll("#ml-tabs [data-ml]").forEach(b => b.addEventListener("click", () => {
  mlTab = b.dataset.ml; document.querySelectorAll("#ml-tabs [data-ml]").forEach(x => x.setAttribute("aria-selected", String(x === b))); mlPintar();
}));
function mlPintarUltimo() {
  const d = mlD, u = d.sorteos[d.sorteos.length - 1], c = $("ml-ultimo"); c.innerHTML = "";
  const card = el("div", "mt-card");
  card.append(el("h3", "", `Último sorteo: ${d.nombre} #${u[0]}`),
    el("p", "hint", new Date(u[1] + "T12:00:00").toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + (u[9] ? ` · bolsa de $${Number(u[9]).toLocaleString("es-MX")}` : "")),
    mlBolas(u.slice(2, 8), { adic: u[8] || null }));
  const comb = mlC(d.n, 6), [primerConcurso, primeraFecha] = d.sorteos[0];
  // cómo le fue a cada teoría en este sorteo (se llena solo, sin estorbar)
  const fue = el("div", "ml-fue"); card.append(fue);
  const jg = mlJuego;
  fetch(`/api/melate?op=ver&juego=${jg}&t=${Math.floor(Date.now() / 300000)}`).then(r => r.ok ? r.json() : null).then(R => {
    if (!R || mlJuego !== jg) return;
    const s = (R.sorteos || []).find(x => Number(x.concurso) === Number(u[0]) && x.calificado);
    fue.innerHTML = "";
    if (s) {
      fue.append(el("b", "", "📒 Así le fue a cada teoría en este sorteo"));
      const f = el("div", "ml-fue-fila");
      [...s.teorias].sort((a, b) => (b.aciertos || 0) - (a.aciertos || 0)).forEach(t => {
        const ch = el("span", "ml-fue-ch" + ((t.aciertos || 0) >= 2 ? " ok" : ""));
        ch.append(el("small", "", (ML_ESTRATEGIAS[t.teoria] || [t.teoria])[0]), el("b", "", `${t.aciertos ?? 0} de 6`));
        f.append(ch);
      });
      fue.append(f);
    } else fue.append(el("p", "hint", "📒 Este sorteo todavía no se califica: se revisa solo cada hora."));
    const b = el("button", "", "Ver todos los sorteos en ¿Cómo nos fue? →"); b.type = "button"; b.onclick = () => mlIrTab("registro");
    fue.append(b);
  }).catch(() => {});
  card.append(el("p", "hint", `Elegir 6 de ${d.n}: ${comb.toLocaleString("es-MX")} combinaciones. Atinarle a las 6 con un boleto es 1 en ${comb.toLocaleString("es-MX")}. Analizamos ${d.sorteos.length.toLocaleString("es-MX")} sorteos desde el #${primerConcurso} (${primeraFecha.slice(0, 4)}), cuando empezó el formato actual.`));
  c.append(card);
}
function mlIrTab(t) {
  const b = document.querySelector(`#ml-tabs [data-ml="${t}"]`);
  if (!b) return;
  b.click(); b.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  setTimeout(() => $("ml-panel").scrollIntoView({ block: "start", behavior: "smooth" }), 150);
}
function mlTarjeta(titulo, explica) { const c = el("div", "mt-card"); c.append(el("h3", "", titulo)); if (explica) { const p = el("p", "hint"); p.innerHTML = explica; c.append(p); } return c; }
function mlComboCaja(clave, combo) {
  const b = el("div", "ml-combo");
  b.append(el("b", "", `Tu combinación con la teoría ${ML_ESTRATEGIAS[clave] ? ML_ESTRATEGIAS[clave][0] : ""} para el próximo sorteo:`), mlBolas(combo));
  const f = el("div", "fila");
  const pr = el("button", "primary", "🧪 Ponerla a prueba"); pr.type = "button"; pr.onclick = () => { mlSel = combo.slice(); mlIrA("prueba"); };
  const gu = el("button", "", "💾 Guardarla"); gu.type = "button"; gu.onclick = () => { mlGuardar(combo, ML_ESTRATEGIAS[clave] ? ML_ESTRATEGIAS[clave][0] : "Mía"); gu.textContent = "✓ Guardada"; gu.disabled = true; };
  f.append(pr, gu); b.append(f);
  return b;
}
function mlIrA(t) { const b = document.querySelector(`#ml-tabs [data-ml="${t}"]`); b.click(); b.scrollIntoView({ block: "nearest", inline: "center" }); $("ml-tabs").scrollIntoView({ behavior: "smooth" }); }
const mlGuardadas = () => { try { return JSON.parse(localStorage.getItem("melate-mias")) || []; } catch (e) { return []; } };
function mlGuardar(combo, teoria) { try { const l = mlGuardadas(); l.unshift({ j: mlJuego, c: combo, t: teoria, desde: mlD.sorteos[mlD.sorteos.length - 1][0], f: Date.now() }); localStorage.setItem("melate-mias", JSON.stringify(l.slice(0, 30))); } catch (e) {} }
function mlBarras(vals, esperado, resaltar = []) {          // gráfica de barras sencilla en SVG
  const n = vals.length, mx = Math.max(...vals, esperado) * 1.08, W = 600, H = 150, bw = W / n;
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"); s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.setAttribute("class", "ml-barras"); s.setAttribute("preserveAspectRatio", "none");
  s.setAttribute("role", "img"); s.setAttribute("aria-label", "Veces que salió cada número contra lo esperado");
  vals.forEach((v, i) => { const r = document.createElementNS(ns, "rect"); const h = v / mx * (H - 4);
    r.setAttribute("x", i * bw + bw * .12); r.setAttribute("width", bw * .76); r.setAttribute("y", H - h); r.setAttribute("height", h); r.setAttribute("rx", 1.5);
    r.setAttribute("fill", resaltar.includes(i + 1) ? "var(--accent)" : "var(--muted)"); r.setAttribute("opacity", resaltar.includes(i + 1) ? "1" : ".45");
    const t = document.createElementNS(ns, "title"); t.textContent = `${i + 1}: ${v} veces`; r.append(t); s.append(r); });
  const l = document.createElementNS(ns, "line"); const y = H - esperado / mx * (H - 4);
  l.setAttribute("x1", 0); l.setAttribute("x2", W); l.setAttribute("y1", y); l.setAttribute("y2", y); l.setAttribute("stroke", "var(--win)"); l.setAttribute("stroke-width", 2); l.setAttribute("stroke-dasharray", "6 4");
  s.append(l); return s;
}
function mlPintar() {
  if (!mlD) return;
  const p = $("ml-panel"), d = mlD, n = d.n, full = d.e, Sf = d.sorteos.length, r = mlRng(Date.now() % 1e6);
  const sor = mlFiltrar(), S = sor.length, esp = S * 6 / n, per = ML_PER[mlPer];
  // conteos del periodo elegido; el "sin salir" siempre se mide contra el último sorteo
  const e = S === Sf ? full : { ...mlEstado(sor, n, S), ult: full.ult, t: full.t };
  const sdE = Math.sqrt(esp * (1 - 6 / n));
  p.innerHTML = "";
  const usaPer = !["reduccion", "prueba", "registro"].includes(mlTab);
  $("ml-per").hidden = !usaPer;
  if (usaPer && S < 60) p.append(el("p", "ml-aviso", `⚠️ En ${per} solo hubo ${S} sorteos. Con tan pocos, las diferencias entre números son enormes por puro azar: justo lo que hace creer que hay "calientes" y "fríos".`));
  if (mlTab === "numeros") {
    const c = mlTarjeta(`📊 Cada número en ${per} (${S} sorteos)`,
      `<b>Frecuencia</b> = cuántas veces salió en el periodo. Si todo es azar, cada número debería salir unas <b>${esp.toFixed(esp < 20 ? 1 : 0)}</b> veces (línea verde). <b>Tendencia</b> = si en este periodo salió más (↑) o menos (↓) de lo normal, más allá de la variación típica (±${sdE.toFixed(1)}). <b>Atraso</b> = sorteos que lleva sin salir hasta hoy.`);
    c.append(mlBarras(e.f.slice(1), esp));
    const orden = el("div", "mt-tabs"); let modo = "num";
    const grid = el("div", "ml-grid");
    const pinta = () => {
      grid.innerHTML = "";
      const ids = Array.from({ length: n }, (_, i) => i + 1);
      if (modo === "veces" || modo === "tend") ids.sort((a, b) => e.f[b] - e.f[a]); if (modo === "atraso") ids.sort((a, b) => (e.ult[a] - e.ult[b]));
      if (modo === "tend") ids.sort((a, b) => Math.abs(e.f[b] - esp) - Math.abs(e.f[a] - esp));
      ids.forEach(x => { const atr = Sf - 1 - e.ult[x], dif = e.f[x] - esp, cel = el("div", "ml-num"), up = dif > sdE, dn = dif < -sdE;
        const bo = el("span", "ml-bola chica", String(x)); bo.style.setProperty("--bc", mlColor(x));
        cel.append(bo, el("b", "", `${e.f[x]}×`), el("span", up ? "up" : dn ? "down" : "", `${up ? "↑" : dn ? "↓" : "→"} ${dif >= 0 ? "+" : ""}${dif.toFixed(esp < 20 ? 1 : 0)}`), el("span", "", `${atr} sin salir`));
        grid.append(cel); });
    };
    [["num", "Por número"], ["veces", "Más veces"], ["tend", "Más fuera de lo normal"], ["atraso", "Más atrasados"]].forEach(([k, t]) => {
      const b = el("button", "", t); b.type = "button"; b.setAttribute("aria-selected", String(k === modo));
      b.onclick = () => { modo = k; orden.querySelectorAll("button").forEach(x => x.setAttribute("aria-selected", String(x === b))); pinta(); }; orden.append(b); });
    pinta(); c.append(orden, grid); p.append(c);
    const mx = Math.max(...e.f.slice(1)), mn = Math.min(...e.f.slice(1));
    const fuera = Array.from({ length: n }, (_, i) => i + 1).filter(x => Math.abs(e.f[x] - esp) > 2 * sdE).length;
    p.append(mlTarjeta("¿Qué significa?", `En ${per} el que más salió lleva <b>${mx}</b> y el que menos <b>${mn}</b>. Parece mucha diferencia, pero con ${S} sorteos el azar solo ya produce diferencias así: la variación normal es de ±${(2 * sdE).toFixed(esp < 20 ? 1 : 0)} veces. Por puro azar se esperan unos ${Math.round(n * .046)} números "muy fuera de lo normal" y hubo <b>${fuera}</b>. Cambia el periodo y verás que los "calientes" de un periodo no son los del otro. En ⚖️ <b>¿Es justo?</b> está la prueba formal.`));
  }
  if (mlTab === "calientes") {
    const c = mlTarjeta("🔥 Teoría de los números calientes",
      "Dice que los números que más han salido \"están en racha\" y van a seguir saliendo. <b>El problema:</b> las esferas no tienen memoria. Si un número salió mucho fue por azar, y eso no cambia su probabilidad en el siguiente sorteo.");
    const top = mlTop(n, x => e.f[x], 10), rec = mlTop(n, x => e.rec[x] * 1000 + e.f[x], 10);
    c.append(el("b", "", `Los 10 que más salieron en ${per}`), mlBolas(top, { chica: true }), el("b", "", `Los 10 más calientes en los últimos ${Math.min(50, S)} sorteos de ese periodo`), mlBolas(rec, { chica: true }),
      mlBarras(e.f.slice(1), esp, top));
    c.append(mlComboCaja("calientes", mlCombo("calientes", e, n, r, d.tip)), mlComboCaja("recientes", mlCombo("recientes", e, n, r, d.tip)));
    p.append(c);
  }
  if (mlTab === "frios") {
    const c = mlTarjeta("🧊 Teoría de los números fríos",
      "Es la contraria: los que menos han salido \"ya se tienen que emparejar\" (la famosa <b>falacia del jugador</b>). A la larga las frecuencias sí se parecen, pero no porque los fríos \"recuperen\": es porque los números grandes diluyen las diferencias.");
    const fr = mlTop(n, x => e.f[x], 10, true);
    c.append(el("b", "", `Los 10 que menos salieron en ${per}`), mlBolas(fr, { chica: true }), mlBarras(e.f.slice(1), esp, fr), mlComboCaja("frios", mlCombo("frios", e, n, r, d.tip)));
    p.append(c);
  }
  if (mlTab === "atrasados") {
    const gapEsp = n / 6;
    // atraso máximo histórico de cada número
    const maxGap = new Array(n + 1).fill(0), ultI = new Array(n + 1).fill(-1);
    d.sorteos.forEach((s2, i) => { for (let k = 2; k < 8; k++) { const x = s2[k]; maxGap[x] = Math.max(maxGap[x], i - ultI[x] - 1); ultI[x] = i; } });
    const at = mlTop(n, x => Sf - 1 - e.ult[x], 10);
    const c = mlTarjeta("⏳ Teoría de los números atrasados",
      `Dice que si un número lleva mucho sin salir, \"ya le toca\". En promedio un número sale cada <b>${gapEsp.toFixed(1)}</b> sorteos, pero a veces pasan muchos más sin salir, por puro azar. Que lleve tiempo sin salir no le sube la probabilidad: sigue siendo 6 de ${n} en cada sorteo.`);
    const t = el("table", "ml-tabla"); t.innerHTML = "<thead><tr><th>Número</th><th>Sin salir</th><th>Su récord</th><th>Promedio</th></tr></thead>";
    const tb = el("tbody"); at.forEach(x => { const tr = el("tr"); tr.innerHTML = `<td>${x}</td><td>${Sf - 1 - e.ult[x]} sorteos</td><td>${maxGap[x]}</td><td>${gapEsp.toFixed(1)}</td>`; tb.append(tr); }); t.append(tb);
    c.append(t, mlComboCaja("atrasados", mlCombo("atrasados", e, n, r, d.tip)));
    p.append(c);
  }
  if (mlTab === "patrones") {
    const c = mlTarjeta("🧩 Teoría de los patrones",
      "Dice que conviene jugar combinaciones \"balanceadas\": 3 pares y 3 nones, mitad bajos y mitad altos, una suma intermedia, sin muchos consecutivos. <b>La trampa:</b> esas combinaciones salen más seguido solo porque <b>hay muchísimas más</b> de ese tipo. Cada boleto en particular tiene la misma probabilidad que 1-2-3-4-5-6.");
    // observado vs teoría (simulada)
    const rr = mlRng(11), N2 = 20000, cuenta = (arr, fn) => { const m = {}; arr.forEach(x => { const k = fn(x); m[k] = (m[k] || 0) + 1; }); return m; };
    const teo = Array.from({ length: N2 }, () => mlAzar(n, rr)), obs = sor.map(s2 => s2.slice(2, 8));
    c.append(el("p", "hint", `Periodo: ${per} (${S} sorteos).`));
    const filas = [
      ["Pares / nones", c2 => { const pa = c2.filter(x => x % 2 === 0).length; return `${pa} pares`; }],
      ["Bajos (≤" + Math.floor(n / 2) + ") / altos", c2 => `${c2.filter(x => x <= n / 2).length} bajos`],
      ["Consecutivos", c2 => { const k = c2.filter((x, i) => i && x - c2[i - 1] === 1).length; return k === 0 ? "ninguno" : k === 1 ? "1 par" : "2 o más"; }],
      ["Suma", c2 => { const sm = c2.reduce((a, b) => a + b, 0); return sm < d.tip.s1 ? "baja" : sm > d.tip.s3 ? "alta" : "media"; }],
    ];
    filas.forEach(([nom, fn]) => {
      const co = cuenta(obs, fn), ct = cuenta(teo, fn), claves = [...new Set([...Object.keys(ct), ...Object.keys(co)])].sort();
      const t = el("table", "ml-tabla"); t.innerHTML = `<thead><tr><th>${nom}</th><th>Salió</th><th>Lo que da el azar</th></tr></thead>`;
      const tb = el("tbody");
      claves.forEach(k => { const a = (co[k] || 0) / obs.length * 100, b = (ct[k] || 0) / N2 * 100; if (a < .5 && b < .5) return;
        const tr = el("tr"); tr.innerHTML = `<td>${k}</td><td>${a.toFixed(1)}%</td><td>${b.toFixed(1)}%</td>`; tb.append(tr); });
      t.append(tb); c.append(t);
    });
    c.append(el("p", "hint", `Fíjate: lo que "salió" es casi igual a "lo que da el azar". Los patrones no son una pista, son el reflejo de cuántas combinaciones hay de cada tipo. Suma "media" = entre ${d.tip.s1} y ${d.tip.s3}.`));
    c.append(mlComboCaja("patron", mlCombo("patron", e, n, r, d.tip)));
    p.append(c);
  }
  if (mlTab === "reduccion") mlPintarReduccion(p);
  if (mlTab === "registro") mlPintarRegistro(p);
  if (mlTab === "prueba") mlPintarPrueba(p);
  if (mlTab === "justo") {
    let chi = 0; for (let x = 1; x <= n; x++) chi += (e.f[x] - esp) ** 2 / esp;
    const df = n - 1, z = (Math.cbrt(chi / df) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df));
    const phi = zz => { const t = 1 / (1 + .2316419 * Math.abs(zz)), dd = .3989423 * Math.exp(-zz * zz / 2); const pr = dd * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return zz > 0 ? 1 - pr : pr; };
    const p2 = 1 - phi(z);
    const c = mlTarjeta("⚖️ ¿El sorteo es justo? (prueba de chi-cuadrada)",
      `Compara cuántas veces salió cada número contra lo que daría el azar puro (${esp.toFixed(1)} cada uno). Si alguna esfera o la máquina tuvieran sesgo, saldría un valor muy grande y una probabilidad muy chica (menos de 1%).`);
    const t = el("table", "ml-tabla");
    t.innerHTML = `<tbody><tr><td>Sorteos analizados (${per})</td><td>${S}</td></tr><tr><td>Chi-cuadrada</td><td>${chi.toFixed(1)}</td></tr><tr><td>Lo normal con azar puro</td><td>alrededor de ${df} (±${Math.round(2 * Math.sqrt(2 * df))})</td></tr><tr><td>Probabilidad de ver diferencias así por azar</td><td class="${p2 < .01 ? "no" : "ok"}">${(p2 * 100).toFixed(p2 < .01 ? 2 : 0)}%</td></tr></tbody>`;
    const v = el("div", "ml-veredicto" + (p2 < .01 ? " rojo" : ""));
    v.innerHTML = p2 < .01 ? "🚨 Las diferencias son más grandes de lo que el azar suele dar. Podría haber algo raro (o ser uno de esos casos de 1 en 100). Valdría la pena revisarlo con más sorteos."
      : `✅ <b>No hay evidencia de sesgo.</b> Las diferencias entre números son del tamaño que produce el azar. Los "calientes" y "fríos" son ruido normal.`;
    c.append(t, v);
    if (esp < 5) c.append(el("p", "ml-aviso", `Con ${S} sorteos cada número debería salir apenas ${esp.toFixed(1)} veces: la prueba no es confiable con tan pocos datos. Usa 2 años o más.`));
    p.append(c);
  }
}
// 📒 "¿Cómo nos fue?": antes de cada sorteo el servidor guarda lo que dice cada teoría y después lo califica solo
const ML_TEO_NOM = { ...Object.fromEntries(Object.entries(ML_ESTRATEGIAS).map(([k, v]) => [k, v[0]])) };
async function mlPintarRegistro(p) {
  const d = mlD, n = d.n, jg = mlJuego;
  const c = mlTarjeta("📒 ¿Cómo nos fue? La prueba en vivo",
    "Antes de cada sorteo, la app guarda sola la combinación que arma cada teoría, sin apostar nada. Cuando sale el resultado oficial la califica. Nadie puede cambiarla después, y si se guardó tarde (después del sorteo) no cuenta. Es la prueba más honesta: hacia adelante y sin ver el futuro.");
  const caja = el("div"); caja.append(el("p", "hint", "⏳ Revisando el registro…")); c.append(caja); p.append(c);
  let R;
  try { const r = await fetch(`/api/melate?op=registro&juego=${jg}`); R = await r.json(); if (!r.ok) throw new Error(R.error); }
  catch (e) { caja.innerHTML = ""; caja.append(el("p", "empty", e.message || "No se pudo leer el registro.")); return; }
  if (mlTab !== "registro" || mlJuego !== jg) return;
  caja.innerHTML = "";
  const res = R.resumen || [], sor = R.sorteos || [];
  // marcador acumulado
  if (res.length) {
    const N = Math.max(...res.map(x => x.sorteos));
    const t = el("table", "ml-tabla");
    t.innerHTML = `<thead><tr><th>Teoría</th><th>Sorteos</th><th>2</th><th>3</th><th>4</th><th>5+</th><th>Prom.</th></tr></thead>`;
    const tb = el("tbody");
    res.slice().sort((a, b) => b.prom - a.prom).forEach(x => { const tr = el("tr");
      tr.innerHTML = `<td>${ML_TEO_NOM[x.teoria] || x.teoria}</td><td>${x.sorteos}</td><td>${x.a2}</td><td>${x.a3}</td><td>${x.a4}</td><td>${x.a5 + x.a6}</td><td>${Number(x.prom).toFixed(2)}</td>`; tb.append(tr); });
    const tr = el("tr"); tr.innerHTML = `<td><b>🎯 Lo que da el azar</b></td><td>${N}</td><td><b>${(N * mlP(n, 2)).toFixed(1)}</b></td><td><b>${(N * mlP(n, 3)).toFixed(1)}</b></td><td><b>${(N * mlP(n, 4)).toFixed(2)}</b></td><td><b>${(N * (mlP(n, 5) + mlP(n, 6))).toFixed(3)}</b></td><td><b>${(36 / n).toFixed(2)}</b></td>`; tb.append(tr);
    t.append(tb);
    caja.append(el("b", "", "Marcador acumulado (aciertos por sorteo)"), t);
    const v = el("div", "ml-veredicto");
    v.innerHTML = N < 30 ? `⏳ Llevamos ${N} sorteo${N === 1 ? "" : "s"} calificado${N === 1 ? "" : "s"}. Con tan pocos cualquier teoría puede ir "ganando" por suerte; a partir de ~30 sorteos el marcador empieza a decir algo.`
      : `Promedio que da el azar: <b>${(36 / n).toFixed(2)}</b> aciertos por sorteo. Si una teoría sirviera, su promedio se separaría de ese número y se mantendría arriba sorteo tras sorteo. Si todas rondan lo mismo, la teoría queda desmentida.`;
    caja.append(v);
  } else caja.append(el("div", "ml-veredicto", "🆕 El registro empezó hoy. En cuanto pase el próximo sorteo verás aquí cómo le fue a cada teoría, y el marcador se irá llenando solo."));
  // sorteo por sorteo
  sor.forEach(x => {
    const box = el("div", "ml-combo");
    if (!x.calificado) {
      box.append(el("b", "", `⏳ Próximo sorteo #${x.concurso}: lo que dice cada teoría (guardado ${new Date(x.creado).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})`));
      x.teorias.forEach(t2 => { const f = el("div", "ml-bolas"); f.append(el("small", "", (ML_TEO_NOM[t2.teoria] || t2.teoria) + ":")); f.append(...mlBolas(t2.combo, { chica: true }).childNodes); box.append(f); });
    } else {
      const mejor = Math.max(...x.teorias.map(t2 => t2.aciertos || 0)), quien = x.teorias.filter(t2 => t2.aciertos === mejor).map(t2 => ML_TEO_NOM[t2.teoria] || t2.teoria);
      box.append(el("b", "", `Sorteo #${x.concurso} · ${new Date(x.fecha + "T12:00:00").toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" })}`), mlBolas(x.salio, { chica: true, adic: x.adicional }));
      x.teorias.slice().sort((a, b) => (b.aciertos || 0) - (a.aciertos || 0)).forEach(t2 => {
        const f = el("div", "ml-bolas"); f.append(el("small", "", `${ML_TEO_NOM[t2.teoria] || t2.teoria}: ${t2.aciertos} acierto${t2.aciertos === 1 ? "" : "s"}${t2.adic ? " + adicional" : ""}`));
        f.append(...mlBolas(t2.combo, { chica: true, marcar: x.salio }).childNodes); box.append(f); });
      box.append(el("p", "hint", mejor <= 1 ? `❌ Todas fallaron: la mejor atinó apenas ${mejor}.` : `Le fue "mejor" a ${quien.join(", ")} con ${mejor} aciertos${mejor < 3 ? ", que no alcanza premio" : ""}.` + (x.a_tiempo ? "" : " ⚠️ Esta se guardó tarde y no cuenta en el marcador.")));
    }
    caja.append(box);
  });
}
function mlSelector(lista, max, alCambiar) {
  const g = el("div", "ml-sel");
  for (let x = 1; x <= mlD.n; x++) { const b = el("button", "", String(x)); b.type = "button"; b.setAttribute("aria-pressed", String(lista.includes(x)));
    b.onclick = () => { const i = lista.indexOf(x); if (i >= 0) lista.splice(i, 1); else if (lista.length < max) lista.push(x); else return; lista.sort((a, c) => a - c); b.setAttribute("aria-pressed", String(lista.includes(x))); alCambiar(); };
    g.append(b); }
  return g;
}
function mlRueda(nums) {        // reducción: garantiza 3 aciertos si salen 4 de tus números (cubrimiento voraz)
  const k = nums.length, idx = [...Array(k).keys()], comb = (arr, r) => { const out = []; const rec = (s, a) => { if (a.length === r) { out.push(a); return; } for (let i = s; i < arr.length; i++) rec(i + 1, [...a, arr[i]]); }; rec(0, []); return out; };
  const boletos = comb(idx, 6), meta = comb(idx, 4), cubiertos = new Array(meta.length).fill(false), elegidos = [];
  const cubre = (b, m) => m.filter(x => b.includes(x)).length >= 3;
  while (cubiertos.some(x => !x)) {
    let mejor = null, pts = -1;
    for (const b of boletos) { let c = 0; meta.forEach((m, i) => { if (!cubiertos[i] && cubre(b, m)) c++; }); if (c > pts) { pts = c; mejor = b; } }
    elegidos.push(mejor); meta.forEach((m, i) => { if (cubre(mejor, m)) cubiertos[i] = true; });
  }
  return elegidos.map(b => b.map(i => nums[i]));
}
function mlPintarReduccion(p) {
  const d = mlD, n = d.n;
  const c = mlTarjeta("🗂️ Sistemas de reducción (ruedas)",
    "Eliges más de 6 números (de 7 a 12) y en vez de jugar <b>todas</b> las combinaciones posibles (sistema completo, carísimo) juegas solo algunas, acomodadas para \"garantizar\" un premio chico <b>si</b> salen varios de tus números. <b>Lo que no te dicen:</b> la garantía depende de que salgan 4 de tus números, que es rarísimo, y cada boleto extra tiene el mismo valor esperado negativo. Organiza tus boletos, no te da ventaja.");
  const info = el("div"), lista = el("div", "ml-combo");
  const precio = el("input"); precio.type = "number"; precio.min = "0"; precio.step = "1"; precio.placeholder = "Precio por boleto (opcional)"; precio.setAttribute("aria-label", "Precio por boleto");
  const pinta = () => {
    info.innerHTML = ""; lista.innerHTML = "";
    const k = mlRed.length;
    if (k < 7) { info.append(el("p", "hint", `Elige de 7 a 12 números (llevas ${k}).`)); return; }
    const total = mlC(k, 6), rueda = mlRueda(mlRed), pr = Number(precio.value) || 0;
    // ¿cuántas veces en la historia salieron 4 o más de estos números?
    let c4 = 0, c5 = 0, c6 = 0; d.sorteos.forEach(s2 => { const a = s2.slice(2, 8).filter(x => mlRed.includes(x)).length; if (a >= 4) c4++; if (a >= 5) c5++; if (a >= 6) c6++; });
    const t = el("table", "ml-tabla");
    t.innerHTML = `<tbody><tr><td>Sistema completo (todas)</td><td>${total} boletos${pr ? " = " + fmt(total * pr) : ""}</td></tr>
      <tr><td>Sistema reducido (garantía "3 si salen 4")</td><td>${rueda.length} boletos${pr ? " = " + fmt(rueda.length * pr) : ""}</td></tr>
      <tr><td>En ${d.sorteos.length} sorteos, ¿cuántas veces salieron 4+ de tus ${k}?</td><td>${c4} (${(c4 / d.sorteos.length * 100).toFixed(2)}%)</td></tr>
      <tr><td>…5 o más</td><td>${c5}</td></tr><tr><td>…las 6</td><td>${c6}</td></tr></tbody>`;
    info.append(t, el("p", "hint", `Con ${k} números, que salgan 4 o más pasa en promedio ${(100 * [4, 5, 6].reduce((a, j) => a + mlC(k, j) * mlC(n - k, 6 - j), 0) / mlC(n, 6)).toFixed(2)}% de los sorteos. Casi siempre la "garantía" no aplica y pagas ${rueda.length} boletos.`));
    lista.append(el("b", "", `Tus ${rueda.length} boletos reducidos:`));
    rueda.forEach(b => lista.append(mlBolas(b, { chica: true })));
  };
  precio.oninput = pinta;
  c.append(mlSelector(mlRed, 12, pinta), precio, info, lista); p.append(c); pinta();
}
function mlBacktest(cuantos, mias) {
  const d = mlD, n = d.n, S = d.sorteos.length, ini = Math.max(60, S - cuantos), r = mlRng(2024);
  const e = mlEstado(d.sorteos, n, ini);
  const claves = [...Object.keys(ML_ESTRATEGIAS), ...(mias && mias.length === 6 ? ["mias"] : [])];
  const res = Object.fromEntries(claves.map(k => [k, new Array(7).fill(0)]));
  for (let i = ini; i < S; i++) {
    const sal = d.sorteos[i].slice(2, 8);
    claves.forEach(k => { const c = k === "mias" ? mias : mlCombo(k, e, n, r, d.tip); res[k][c.filter(x => sal.includes(x)).length]++; });
    for (let k = 2; k < 8; k++) { const x = d.sorteos[i][k]; e.f[x]++; e.ult[x] = i; }
    // ventana de 50 para la tendencia
    for (let x = 1; x <= n; x++) e.rec[x] = 0;
    for (let j = Math.max(0, i - 49); j <= i; j++) for (let k = 2; k < 8; k++) e.rec[d.sorteos[j][k]]++;
    e.t = i + 1;
  }
  return { res, N: S - ini, claves };
}
function mlPintarPrueba(p) {
  const d = mlD, n = d.n;
  const c = mlTarjeta("🧪 A prueba: ¿alguna teoría le gana al azar?",
    "Viajamos al pasado: antes de cada sorteo, cada teoría arma su combinación usando <b>solo lo que se sabía hasta ese día</b>, y la comparamos con lo que salió de verdad. Si alguna teoría sirviera, atinaría más que el azar. Puedes meter también tus propios 6 números.");
  const sel = mlSelector(mlSel, 6, () => { lab.textContent = mlSel.length === 6 ? `Tus números: ${mlSel.join(" - ")}` : `Elige 6 números (llevas ${mlSel.length})`; });
  const lab = el("b", "", mlSel.length === 6 ? `Tus números: ${mlSel.join(" - ")}` : `Tus números (opcional): elige 6 (llevas ${mlSel.length})`);
  const filaN = el("div", "mt-tabs"); let cuantos = 500;
  [[200, "200 sorteos"], [500, "500"], [1000, "1,000"], [99999, "Todos"]].forEach(([v, t]) => { const b = el("button", "", t); b.type = "button"; b.setAttribute("aria-selected", String(v === cuantos));
    b.onclick = () => { cuantos = v; filaN.querySelectorAll("button").forEach(x => x.setAttribute("aria-selected", String(x === b))); }; filaN.append(b); });
  const go = el("button", "primary", "▶️ Correr la prueba"); go.type = "button";
  const out = el("div");
  go.onclick = () => {
    go.disabled = true; out.innerHTML = '<p class="hint">⏳ Reviviendo sorteos…</p>';
    setTimeout(() => {
      const { res, N, claves } = mlBacktest(cuantos, mlSel.slice());
      const t = el("table", "ml-tabla");
      t.innerHTML = `<thead><tr><th>Teoría</th><th>3</th><th>4</th><th>5</th><th>6</th><th>Promedio</th></tr></thead>`;
      const tb = el("tbody");
      const espK = k => N * mlP(n, k), prom = a => a.reduce((s2, v, k) => s2 + v * k, 0) / N;
      claves.forEach(k => { const a = res[k], tr = el("tr"), nom = k === "mias" ? "⭐ Tus números" : ML_ESTRATEGIAS[k][0];
        tr.innerHTML = `<td>${nom}</td><td>${a[3]}</td><td>${a[4]}</td><td>${a[5]}</td><td>${a[6]}</td><td>${prom(a).toFixed(3)}</td>`; tb.append(tr); });
      const tr = el("tr"); tr.innerHTML = `<td><b>🎯 Lo que da el azar</b></td><td><b>${espK(3).toFixed(1)}</b></td><td><b>${espK(4).toFixed(2)}</b></td><td><b>${espK(5).toFixed(3)}</b></td><td><b>${espK(6).toFixed(4)}</b></td><td><b>${(36 / n).toFixed(3)}</b></td>`; tb.append(tr);
      t.append(tb);
      // veredicto: aciertos de 3+ contra lo esperado
      const p3 = mlP(n, 3) + mlP(n, 4) + mlP(n, 5) + mlP(n, 6), e3 = N * p3, sd = Math.sqrt(N * p3 * (1 - p3));
      const lejos = claves.filter(k => Math.abs(res[k].slice(3).reduce((a, b) => a + b, 0) - e3) > 2.5 * sd);
      const mejor = claves.slice().sort((a, b) => res[b].slice(3).reduce((x, y) => x + y, 0) - res[a].slice(3).reduce((x, y) => x + y, 0))[0];
      const v = el("div", "ml-veredicto" + (lejos.length ? " rojo" : ""));
      v.innerHTML = lejos.length ? `🤔 ${lejos.map(k => k === "mias" ? "Tus números" : ML_ESTRATEGIAS[k][0]).join(", ")} se salió de lo normal en esta muestra. Prueba con otro número de sorteos: si fuera real, se repetiría siempre (casi nunca pasa).`
        : `✅ <b>Teoría desmentida.</b> En ${N} sorteos, todas las teorías atinaron 3 o más números entre ${Math.round(e3 - 2 * sd)} y ${Math.round(e3 + 2 * sd)} veces, justo lo que da el azar (${e3.toFixed(1)}). Esta vez "ganó" ${mejor === "mias" ? "con tus números" : ML_ESTRATEGIAS[mejor][0]}, pero es suerte: corre la prueba con otra cantidad de sorteos y cambia el ganador.`;
      out.innerHTML = ""; out.append(el("p", "hint", `Columnas = cuántas veces atinó 3, 4, 5 y 6 números en ${N} sorteos.`), t, v);
      go.disabled = false;
    }, 30);
  };
  c.append(lab, sel, el("b", "", "¿Cuántos sorteos hacia atrás?"), filaN, go, out);
  p.append(c);
  // combinaciones guardadas: cómo les fue después de guardarlas
  const g = mlGuardadas().filter(x => x.j === mlJuego);
  if (g.length) {
    const c2 = mlTarjeta("💾 Tus combinaciones guardadas", "Cómo les ha ido en los sorteos que hubo <b>después</b> de guardarlas: la prueba real, sin ver el futuro.");
    g.forEach(x => { const desp = d.sorteos.filter(s2 => s2[0] > x.desde), mejor = desp.reduce((m, s2) => Math.max(m, s2.slice(2, 8).filter(y => x.c.includes(y)).length), 0);
      const ult = d.sorteos[d.sorteos.length - 1].slice(2, 8);
      const fila = el("div", "ml-combo"); fila.append(el("b", "", `${x.t} · guardada en el sorteo #${x.desde}`), mlBolas(x.c, { chica: true, marcar: ult }),
        el("p", "hint", desp.length ? `${desp.length} sorteos después: su mejor resultado fue ${mejor} acierto${mejor === 1 ? "" : "s"}. En el último sorteo atinó ${x.c.filter(y => ult.includes(y)).length}.` : "Todavía no hay sorteo después de guardarla."));
      c2.append(fila); });
    const b = el("button", "", "Borrar mis combinaciones"); b.type = "button"; b.onclick = () => { try { localStorage.removeItem("melate-mias"); } catch (e) {} mlPintar(); };
    c2.append(b); p.append(c2);
  }
}

// ================= ⚽ PROGOL A PRUEBA =================
// Reglas oficiales (tabla de quinielas múltiples de la Lotería Nacional): con T triples, cuántos dobles caben, y precio por quiniela sencilla.
const PG_J = {
  progol: { nom: "Progol", fila: "progol", lista: "partidos", res: "progol", precio: 15, maxD: [8, 6, 5, 3, 2, 0], E: "E", empate: "Empate", base: "del Progol" },
  revancha: { nom: "Revancha", fila: "progol", lista: "revancha", res: "revancha", precio: 5, maxD: [3, 3, 3], E: "E", empate: "Empate", base: "del Progol",
    nota: "La Revancha solo se juega junto con un boleto de Progol: su precio se suma al del Progol." },
  media: { nom: "Media Semana", fila: "media", lista: "partidos", res: "media", precio: 15, maxD: [3, 3, 3], E: "E", empate: "Empate", base: "de Media Semana" },
  protouch: { nom: "Protouch", fila: "protouch", lista: "partidos", res: "protouch", precio: 10, maxD: [8, 6, 5, 3, 2, 0], E: "D", empate: "Dif. ≤6", base: "del Protouch",
    nota: "En Protouch: L = gana el local por 7 o más, D = diferencia de 6 puntos o menos (para cualquiera), V = gana la visita por 7 o más. Además, el Protouch Inicial: qué equipo anota el primer touchdown y en qué cuarto (o Sin touch)." },
};
let pgJ = "progol", pgTab = "boleto", pgDatos = null, pgSel = {}, pgTam = {}, pgPti = {};
const PTI_K = ["L1", "L2", "L3", "L4", "V1", "V2", "V3", "V4", "S"];
const ptiNom = k => k === "S" ? "Sin touch" : `${k[0] === "L" ? "Local" : "Visita"} en el ${k[1]}º cuarto`;
const ptiMejor = ini => PTI_K.reduce((a, k) => (ini.p[k] || 0) > (ini.p[a] || 0) ? k : a, "L1");
// cuadro del Protouch Inicial: 4 cuartos por equipo + sin touch
function pgInicial(ini, o = {}) {
  const box = el("div"), mx = ptiMejor(ini);
  const celda = k => {
    const b = el(o.elegir ? "button" : "div", "pg-c" + (k === mx ? " max" : "") + (o.res === k ? " ok" : ""));
    if (o.elegir) { b.type = "button"; b.onclick = () => o.elegir(k); b.setAttribute("aria-pressed", String(o.sel === k)); b.setAttribute("aria-label", `${ptiNom(k)} ${(ini.p[k] * 100).toFixed(1)}%`); }
    const v = ini.p[k] || 0, i = el("i"); i.style.height = Math.min(100, Math.round(v * 100)) + "%";
    b.append(i, el("small", "", k === "S" ? "" : k[1] + "º"), el("span", "", (v < .1 ? (v * 100).toFixed(1) : Math.round(v * 100)) + "%"));
    if (o.res === k) b.append(el("span", "pg-res", "✓"));
    return b;
  };
  [["L", ini.local], ["V", ini.visita]].forEach(([lado, nom]) => {
    const f = el("div", "pg-pti"); f.append(el("span", "eq", `${lado === "L" ? "Local" : "Visita"}: ${nom}`));
    [1, 2, 3, 4].forEach(q => f.append(celda(lado + q))); box.append(f);
  });
  const f = el("div", "pg-pti-sin"); f.append(el("span", "eq", "Sin touchdown en tiempo regular"), celda("S")); box.append(f);
  return box;
}
async function pgCargar() {
  const p = $("pg-panel");
  // igual que Melate: si los datos tienen más de 10 minutos se vuelven a pedir (la app pudo quedar abierta desde hace días)
  if (!pgDatos || Date.now() - (pgDatos._t || 0) > 600000) {
    if (!pgDatos) p.innerHTML = '<p class="hint">⏳ Leyendo las quinielas oficiales…</p>';
    try { const r = await fetch("/api/melate?op=progol&t=" + Math.floor(Date.now() / 300000)); const j = await r.json(); if (!r.ok) throw new Error(j.error); j._t = Date.now(); pgDatos = j; }
    catch (e) { if (!pgDatos) { p.innerHTML = ""; p.append(el("p", "empty", e.message || "No se pudo leer el Progol.")); return; } }
  }
  pgPintar();
}
document.querySelectorAll("#pg-tabs [data-pg]").forEach(b => b.addEventListener("click", () => {
  pgTab = b.dataset.pg; document.querySelectorAll("#pg-tabs [data-pg]").forEach(x => x.setAttribute("aria-selected", String(x === b))); pgPintar();
}));
document.querySelectorAll("#pg-juegos [data-pj]").forEach(b => b.addEventListener("click", () => {
  pgJ = b.dataset.pj; document.querySelectorAll("#pg-juegos [data-pj]").forEach(x => x.setAttribute("aria-selected", String(x === b))); if (pgDatos) pgPintar();
}));
const pgK = ["L", "E", "V"], pgNom = { L: "Local", E: "Empate", V: "Visita" };
const pgLetra = k => k === "E" ? PG_J[pgJ].E : k;
const pgOrden = m => [...m].sort((a, b) => pgK.indexOf(a) - pgK.indexOf(b)).join("");
// probabilidad de atinar exactamente k de n (cada partido con su propia probabilidad): Poisson-binomial
function pgDistrib(ps) { let d = [1]; ps.forEach(p => { const n = new Array(d.length + 1).fill(0); d.forEach((v, k) => { n[k] += v * (1 - p); n[k + 1] += v * p; }); d = n; }); return d; }
const pgUno = x => x >= .5 ? Math.round(x * 100) + "%" : x > 0 ? "1 en " + Math.round(1 / x).toLocaleString("es-MX") : "prácticamente imposible";
const pgPeso = n => "$" + Math.round(n).toLocaleString("es-MX");
const pgTamNom = (t, d) => t + d === 0 ? "Sencilla" : [d ? `${d} doble${d > 1 ? "s" : ""}` : "", t ? `${t} triple${t > 1 ? "s" : ""}` : ""].filter(Boolean).join(" + ");
// Dónde poner T triples y D dobles para que el boleto tenga la mayor probabilidad de atinarle a todo (programación dinámica exacta)
function pgMejor(P, t, d) {
  let f = new Map([["0,0", [0, []]]]);
  for (const x of P) {
    const o = [...pgK].sort((a, b) => x.p[b] - x.p[a]);
    const op = [[o[0], x.p[o[0]]], [pgOrden(o[0] + o[1]), x.p[o[0]] + x.p[o[1]]], ["LEV", 1]];
    const g = new Map();
    for (const [key, [lp, m]] of f) {
      const [ft, fd] = key.split(",").map(Number);
      op.forEach(([marca, pr], tipo) => {
        const nt = ft + (tipo === 2), nd = fd + (tipo === 1);
        if (nt > t || nd > d) return;
        const v = lp + Math.log(Math.max(pr, 1e-9)), k2 = nt + "," + nd;
        if (!g.has(k2) || v > g.get(k2)[0]) g.set(k2, [v, [...m, marca]]);
      });
    }
    f = g;
  }
  const r = f.get(t + "," + d); return r ? r[1] : null;
}
function pgTamanos(J, n) { const out = []; J.maxD.forEach((md, t) => { for (let d = 0; d <= md; d++) if (t + d <= n) out.push({ t, d, combos: 2 ** d * 3 ** t, costo: 2 ** d * 3 ** t * J.precio }); }); return out; }
// boletos guardados antes del concurso (o, si es un registro viejo, calculados igual que en el servidor)
function pgBoletos(fila, J) {
  const P = fila.datos[J.lista] || [], g = ((fila.datos.boletos || {})[J.res]) || [];
  return pgTamanos(J, P.length).map(z => { const s = g.find(b => b.t === z.t && b.d === z.d); return { ...z, marcas: s ? s.marcas : pgMejor(P, z.t, z.d), guardado: !!s }; });
}
function pgPtiDe(x, J) {
  if (J.res !== "protouch" || !x.datos.inicial || !x.datos.inicial.p) return null;
  const pr = ((x.resultados || {}).premios || {}).inicial;
  return { elegido: (x.datos.boletos || {}).inicial || ptiMejor(x.datos.inicial), salio: (x.resultados || {}).inicial || null, premio: pr && pr[0] ? pr[0].premio : 0 };
}
// cuántas quinielas sencillas del boleto atinaron k partidos y cuánto pagan
function pgCalifica(marcas, res, premios, bolsa, N, pti) {
  let c = [1];
  marcas.forEach((m, i) => { const ok = res[i] && m.includes(res[i]) ? 1 : 0, mal = m.length - ok, n = new Array(c.length + 1).fill(0); c.forEach((v, k) => { n[k] += v * mal; n[k + 1] += v * ok; }); c = n; });
  let premio = 0, aprox = false;
  c.forEach((cnt, k) => {
    if (!cnt) return;
    const f = (premios || []).find(x => x.aciertos === k);
    if (f) premio += cnt * f.premio;
    else if (k === N && bolsa) { premio += cnt * bolsa; aprox = true; }
  });
  // Protouch Inicial (13+1): las quinielas con 13 aciertos que además atinaron el primer touchdown
  if (pti && pti.elegido && pti.elegido === pti.salio && c[N] && pti.premio) premio += c[N] * pti.premio;
  const mejor = c.reduce((m, v, k) => v ? k : m, 0);
  return { premio, mejor, conteo: c, aprox };
}
function pgFila(p, o = {}) {
  const f = el("div", "pg-fila"), mx = pgK.reduce((a, k) => p.p[k] > p.p[a] ? k : a, "L");
  const eq = el("div", "eq"); eq.append(`${p.local} – ${p.visita}`, el("small", "", (p.liga ? p.liga + " · " : "") + (p.fuente || "")));
  f.append(el("span", "n", String(p.n)), eq);
  pgK.forEach(k => {
    const b = el(o.elegir ? "button" : "div", "pg-c" + (k === mx ? " max" : "") + (o.res === k ? " ok" : ""));
    if (o.elegir) { b.type = "button"; b.onclick = () => o.elegir(k); }
    if (o.sel) b.setAttribute("aria-pressed", String(o.sel.includes(k)));
    if (o.elegir) b.setAttribute("aria-label", `${k === "E" ? PG_J[pgJ].empate : pgNom[k]} ${Math.round(p.p[k] * 100)}%`);
    const i = el("i"); i.style.height = Math.round(p.p[k] * 100) + "%"; b.append(i, el("small", "", pgLetra(k)), el("span", "", Math.round(p.p[k] * 100) + "%"));
    if (o.res === k) b.append(el("span", "pg-res", "✓"));
    f.append(b);
  });
  return f;
}
function pgCabeza() { const c = el("div", "pg-cab"); ["#", "Partido", "Local", PG_J[pgJ].empate, "Visita"].forEach(t => c.append(el("span", "", t))); return c; }
function pgPintar() {
  const p = $("pg-panel"), J = PG_J[pgJ]; p.innerHTML = "";
  const filas = (pgDatos || []).filter(x => (x.juego || "progol") === J.fila && (x.datos[J.lista] || []).length).sort((a, b) => b.concurso - a.concurso);
  const act = filas[0];
  if (J.nota) p.append(el("p", "hint", J.nota));
  if (!act) { p.append(el("p", "empty", `Todavía no se ha leído ninguna quiniela de ${J.nom}. Se revisa sola varias veces al día.`)); return; }
  const d = act.datos, P = d[J.lista], N = P.length, resAct = (act.resultados || {})[J.res];
  if (pgTab === "boleto") {
    const c = mlTarjeta(`🎟️ ${J.nom} · concurso ${act.concurso}`, d.texto || "");
    c.append(pgCabeza()); P.forEach((x, i) => c.append(pgFila(x, { res: resAct ? resAct[i] : null })));
    const best = P.map(x => Math.max(x.p.L, x.p.E, x.p.V)), dist = pgDistrib(best);
    const pTodo = best.reduce((a, b) => a * b, 1), esp = best.reduce((a, b) => a + b, 0), al = k => dist.slice(k).reduce((a, b) => a + b, 0);
    const t = el("table", "ml-tabla");
    t.innerHTML = `<tbody>
      <tr><td>Combinaciones posibles (3<sup>${N}</sup>)</td><td>${(3 ** N).toLocaleString("es-MX")}</td></tr>
      <tr><td>Atinar las ${N} llenando al azar</td><td>${pgUno(1 / 3 ** N)}</td></tr>
      <tr><td>Atinar las ${N} con el boleto <b>más probable</b> (el favorito en cada partido)</td><td><b>${pgUno(pTodo)}</b></td></tr>
      <tr><td>…${N - 1} o más</td><td>${pgUno(al(N - 1))}</td></tr><tr><td>…${N - 2} o más</td><td>${pgUno(al(N - 2))}</td></tr>
      <tr><td>Aciertos que se esperan con ese boleto</td><td>${esp.toFixed(1)} de ${N}</td></tr>
      <tr><td>…y llenando al azar</td><td>${(N / 3).toFixed(1)} de ${N}</td></tr></tbody>`;
    const v = el("div", "ml-veredicto");
    v.innerHTML = `Aunque eligieras siempre lo más probable, atinarle a las ${N} es <b>${pgUno(pTodo)}</b>. El modelo estima ${esp.toFixed(1)} aciertos frente a ${(N / 3).toFixed(1)} al elegir cada resultado al azar. La comparación histórica permite comprobar si esa mejora se observa.`;
    c.append(t, v); p.append(c);
    if (pgJ === "protouch" && d.inicial && d.inicial.p) {
      const ini = d.inicial, mx = ptiMejor(ini), c2 = mlTarjeta(`🏈 Protouch Inicial: ${ini.local} vs ${ini.visita}`,
        `Qué equipo anota el <b>primer touchdown</b> y en qué cuarto, o si no hay touchdown. Para el primer lugar (13+1) hay que atinar los 13 partidos <b>y</b> esto.`);
      c2.append(pgInicial(ini, { res: (act.resultados || {}).inicial }));
      const t2 = el("table", "ml-tabla");
      t2.innerHTML = `<tbody><tr><td>Lo más probable</td><td><b>${ptiNom(mx)}</b> (${Math.round(ini.p[mx] * 100)}%)</td></tr>
        <tr><td>Primer lugar (13+1) con el boleto más probable</td><td><b>${pgUno(pTodo * ini.p[mx])}</b></td></tr>
        <tr><td>Primer lugar llenando todo al azar</td><td>${pgUno(1 / (3 ** N * 9))}</td></tr></tbody>`;
      c2.append(t2, el("p", "hint", `De dónde sale: ${ini.fuente || "estadística NFL"}. En 1,087 partidos de NFL (2022-2025) el primer touchdown cayó en el 1er cuarto 68% de las veces, en el 2º 26%, en el 3º 4%, en el 4º 2% y no hubo touchdown en tiempo regular menos de 1%. El favorito (según la línea) anota primero más seguido, y entre más puntos se esperan, más temprano suele caer.`));
      p.append(c2);
    }
    const fu = {}; P.forEach(x => { const f = x.fuente || ""; const k = f.startsWith("Momios") || f.startsWith("Línea") ? "momios" : f.startsWith("Ranking") ? "elo" : "base"; fu[k] = (fu[k] || 0) + 1; });
    const b = d.base || {};
    p.append(mlTarjeta("¿De dónde salen los porcentajes?", (pgJ === "protouch"
      ? `<b>Línea de puntos</b> (${fu.momios || 0} partidos): de la línea que publican las casas se calcula qué tan seguido el margen final queda en 6 puntos o menos. `
      : `<b>Momios</b> (${fu.momios || 0} partidos): estimaciones que se obtienen al quitar el margen de los precios publicados. <b>Ranking Elo</b> (${fu.elo || 0}): fuerza histórica de cada selección cuando no hay momios. `)
      + `<b>Promedio histórico</b> (${fu.base || 0}): cuando no encontramos el partido se usa cómo suelen terminar los partidos ${J.base} (${Math.round((b.L || 0) * 100)}% L, ${Math.round((b.E || 0) * 100)}% ${J.E}, ${Math.round((b.V || 0) * 100)}% V).`));
  }
  if (pgTab === "arma") {
    const key = pgJ + act.concurso, tams = pgTamanos(J, N);
    if (!pgTam[pgJ]) pgTam[pgJ] = { t: 0, d: 0 };
    const tm = pgTam[pgJ];
    if (!pgSel[key]) pgSel[key] = pgMejor(P, tm.t, tm.d).map(m => [...m]);
    const sel = pgSel[key];
    const c = mlTarjeta(`🧮 Arma tu boleto de ${J.nom}`, `Escoge cuántos dobles y triples quieres (la tabla oficial de la Lotería: arriba cuántas quinielas, abajo cuánto cuesta). La app pone cada doble y triple en los partidos donde más sube tu probabilidad. Luego puedes cambiar marcas a mano.`);
    const grid = el("div", "pg-tam"), tb = el("table"), maxD = Math.max(...J.maxD);
    tb.innerHTML = `<thead><tr><th>Triples ↓ / Dobles →</th>${Array.from({ length: maxD + 1 }, (_, i) => `<th>${i}</th>`).join("")}</tr></thead>`;
    const body = el("tbody");
    J.maxD.forEach((md, t) => {
      const tr = el("tr"); tr.append(el("th", "", String(t)));
      for (let dd = 0; dd <= maxD; dd++) {
        const td = el("td");
        const z = tams.find(x => x.t === t && x.d === dd);
        if (z) {
          const bt = el("button"); bt.type = "button"; bt.setAttribute("aria-pressed", String(tm.t === t && tm.d === dd));
          bt.setAttribute("aria-label", `${pgTamNom(t, dd)}: ${z.combos} quinielas, ${pgPeso(z.costo)}`);
          bt.append(String(z.combos), el("small", "", pgPeso(z.costo)));
          bt.onclick = () => { pgTam[pgJ] = { t, d: dd }; pgSel[key] = pgMejor(P, t, dd).map(m => [...m]); pgPintar(); };
          td.append(bt);
        }
        tr.append(td);
      }
      body.append(tr);
    });
    tb.append(body); grid.append(tb);
    const filasV = el("div"), res = el("div");
    const pinta = () => {
      filasV.innerHTML = ""; filasV.append(pgCabeza());
      P.forEach((x, i) => filasV.append(pgFila(x, { sel: sel[i], elegir: k => { const j = sel[i].indexOf(k); if (j >= 0 && sel[i].length > 1) sel[i].splice(j, 1); else if (j < 0) sel[i].push(k); pinta(); } })));
      const dob = sel.filter(s2 => s2.length === 2).length, tri = sel.filter(s2 => s2.length === 3).length;
      const ok = tri < J.maxD.length && dob <= J.maxD[tri];
      const comb = 2 ** dob * 3 ** tri, ps = P.map((x, i) => sel[i].reduce((a, k) => a + x.p[k], 0)), d2 = pgDistrib(ps), al = k => d2.slice(k).reduce((a, b) => a + b, 0);
      const pp = ps.reduce((a, b) => a * b, 1);
      const ini = pgJ === "protouch" && d.inicial && d.inicial.p ? d.inicial : null;
      if (ini && !pgPti[key]) pgPti[key] = ptiMejor(ini);
      res.innerHTML = "";
      if (ini) {
        res.append(el("b", "", `Protouch Inicial: ${ini.local} vs ${ini.visita} (toca tu opción)`), pgInicial(ini, { sel: pgPti[key], elegir: k => { pgPti[key] = k; pinta(); } }));
      }
      const t = el("table", "ml-tabla");
      t.innerHTML = `<tbody><tr><td>Tu volante</td><td>${pgTamNom(tri, dob)}${ok ? "" : ' <span class="pg-mal">· no lo permite la Lotería</span>'}</td></tr>
        <tr><td>Quinielas que pagas</td><td><b>${comb.toLocaleString("es-MX")}</b> × $${J.precio} = <b>${pgPeso(comb * J.precio)}</b></td></tr>
        <tr><td>Probabilidad de atinar las ${N}</td><td><b>${pgUno(pp)}</b></td></tr>
        <tr><td>…${N - 1} o más</td><td>${pgUno(al(N - 1))}</td></tr>
        <tr><td>…${N - 2} o más</td><td>${pgUno(al(N - 2))}</td></tr>
        <tr><td>Aciertos esperados</td><td>${ps.reduce((a, b) => a + b, 0).toFixed(1)} de ${N}</td></tr>
        ${ini ? `<tr><td>Primer lugar (13+1) con ${ptiNom(pgPti[key])}</td><td><b>${pgUno(pp * (ini.p[pgPti[key]] || 0))}</b></td></tr>` : ""}</tbody>`;
      res.append(t);
      res.append(el("p", "hint", comb > 1 ? `Con ${comb.toLocaleString("es-MX")} quinielas tu probabilidad de las ${N} sube a ${pgUno(pp)}, pero pagas ${comb.toLocaleString("es-MX")} veces más. Para tener 50% de atinarle necesitarías unas ${Math.round(.5 / Math.max(pp / comb, 1e-15)).toLocaleString("es-MX")} quinielas así (${pgPeso(.5 / Math.max(pp / comb, 1e-15) * J.precio)}).` : "Una sola quiniela sencilla: lo que cuesta menos, y lo que menos probabilidad tiene."));
      const rs = el("button", "", "↺ Volver al boleto más probable de este tamaño"); rs.type = "button";
      rs.onclick = () => { pgSel[key] = pgMejor(P, tm.t, tm.d).map(m => [...m]); pgPintar(); };
      res.append(rs);
    };
    pinta(); c.append(grid, filasV, res); p.append(c);
  }
  if (pgTab === "fue") {
    const cal = filas.filter(x => (x.resultados || {})[J.res]);
    const intro = mlTarjeta("📒 ¿Cómo nos fue?", `Antes de cada concurso se guarda la probabilidad de cada partido y el boleto real más probable de <b>cada tamaño permitido</b> (de la sencilla al volante más grande); después de que empieza el primer partido ya no se puede cambiar. Con el resultado oficial y lo que pagó cada lugar, se calcula cuánto costó cada boleto y cuánto habría ganado.`);
    p.append(intro);
    if (!cal.length) { intro.append(el("div", "ml-veredicto", `🆕 Empezamos con el concurso ${act.concurso} de ${J.nom}. En cuanto la Lotería publique resultados y premios verás aquí cuánto costó cada boleto y cuánto habría pagado.`)); return; }
    // acumulado por tamaño de boleto
    const acum = {};
    cal.forEach(x => {
      const r = x.resultados, pr = (r.premios || {})[J.res];
      if (!pr) return;
      const pti = pgPtiDe(x, J);
      pgBoletos(x, J).forEach(b => {
        const g = pgCalifica(b.marcas, r[J.res], pr, r.bolsa, (x.datos[J.lista] || []).length, pti), k = b.t + "," + b.d;
        const a = acum[k] = acum[k] || { t: b.t, d: b.d, n: 0, gasto: 0, gana: 0, premiados: 0 };
        a.n++; a.gasto += b.costo; a.gana += g.premio; if (g.premio > 0) a.premiados++;
      });
    });
    const lista = Object.values(acum).sort((a, b) => a.gasto - b.gasto);
    if (lista.length) {
      const c = mlTarjeta("Si siempre hubieras jugado el boleto más probable…", `Concursos con premios oficiales: ${lista[0].n}. Neto = lo que habría pagado menos lo que costó.`);
      const t = el("table", "ml-tabla pg-res-tabla");
      t.innerHTML = `<thead><tr><th>Boleto</th><th>Costó</th><th>Pagó</th><th>Neto</th></tr></thead><tbody>${lista.map(a => `<tr><td>${pgTamNom(a.t, a.d)}<br><small class="muted">${a.premiados} de ${a.n} con premio</small></td><td>${pgPeso(a.gasto)}</td><td>${pgPeso(a.gana)}</td><td class="${a.gana - a.gasto >= 0 ? "ok" : "no"}">${a.gana - a.gasto >= 0 ? "+" : "−"}${pgPeso(Math.abs(a.gana - a.gasto))}</td></tr>`).join("")}</tbody>`;
      const tot = lista.reduce((s2, a) => ({ g: s2.g + a.gasto, w: s2.w + a.gana }), { g: 0, w: 0 });
      const mejor = lista.reduce((m, x) => (x.gana - x.gasto > m.gana - m.gasto ? x : m), lista[0]);
      c.append(el("p", "hint", `Sencilla: costó ${pgPeso(lista[0].gasto)} y pagó ${pgPeso(lista[0].gana)}. El que mejor ha salido: ${pgTamNom(mejor.t, mejor.d)} (neto ${mejor.gana - mejor.gasto >= 0 ? "+" : "−"}${pgPeso(Math.abs(mejor.gana - mejor.gasto))}).`));
      const det = el("details"); det.append(el("summary", "", `Ver los ${lista.length} tamaños de boleto`), t);
      c.append(det, el("div", "ml-veredicto", tot.w >= tot.g ? `Por ahora, en conjunto, los boletos pagaron más de lo que costaron (${pgPeso(tot.w)} contra ${pgPeso(tot.g)}). Con pocos concursos eso puede ser suerte: hay que ver muchos más.` : `En conjunto costaron ${pgPeso(tot.g)} y pagaron ${pgPeso(tot.w)}: por cada $100 regresaron $${Math.round(tot.w / tot.g * 100)}. Así funcionan las quinielas: una parte grande de lo que se vende no regresa en premios.`));
      p.append(c);
    }
    cal.forEach(x => {
      const P2 = x.datos[J.lista] || [], r = x.resultados[J.res], pr = (x.resultados.premios || {})[J.res], box = mlTarjeta(`${J.nom} · concurso ${x.concurso}`, "");
      const fav = P2.map(y => pgK.reduce((a, k) => y.p[k] > y.p[a] ? k : a, "L"));
      const atino = fav.filter((k, i) => r[i] === k).length, pReal = P2.reduce((a, y, i) => a * (y.p[r[i]] || 1 / 3), 1);
      const sorpresas = P2.filter((y, i) => (y.p[r[i]] || 1) < .25).length;
      box.append(el("p", "hint", `Resultado oficial: ${r.map(pgLetra).join(" ")}. El favorito atinó ${atino} de ${P2.length} (al azar se esperan ${(P2.length / 3).toFixed(1)}). La combinación ganadora tenía ${pgUno(pReal)} según nuestras probabilidades; hubo ${sorpresas} sorpresa${sorpresas === 1 ? "" : "s"} (resultados con menos de 25%).`));
      if (pr && pr.length) box.append(el("p", "hint", "Premio por quiniela sencilla: " + pr.map(z => `${z.aciertos} aciertos ${pgPeso(z.premio)}`).join(" · ") + (x.resultados.bolsa ? ` · bolsa ${pgPeso(x.resultados.bolsa)}` : "")));
      else box.append(el("p", "hint", "Todavía no tenemos lo que pagó cada lugar en este concurso; los boletos se califican solo por aciertos."));
      const pti = pgPtiDe(x, J);
      if (pti) box.append(el("p", "hint", `Protouch Inicial (${x.datos.inicial.local} vs ${x.datos.inicial.visita}): salió ${pti.salio ? ptiNom(pti.salio) : "— (todavía no lo leemos)"}; lo más probable era ${ptiNom(pti.elegido)} (${Math.round((x.datos.inicial.p[pti.elegido] || 0) * 100)}%)${pti.salio ? (pti.salio === pti.elegido ? " ✅" : ` y a lo que salió le dábamos ${((x.datos.inicial.p[pti.salio] || 0) * 100).toFixed(1)}%`) : ""}.`));
      const bs = pgBoletos(x, J).map(b => ({ ...b, g: pgCalifica(b.marcas, r, pr, x.resultados.bolsa, P2.length, pti) }));
      const top = bs.reduce((m, b) => (b.g.premio - b.costo > m.g.premio - m.costo ? b : m), bs[0]);
      if (pr && top) box.append(el("div", "ml-veredicto", top.g.premio > 0 ? `El que mejor salió: ${pgTamNom(top.t, top.d)} — costó ${pgPeso(top.costo)} y pagó ${pgPeso(top.g.premio)}${top.g.aprox ? " (aprox., bolsa)" : ""}.` : `Ningún boleto más probable alcanzó premio en este concurso.`));
      const det = el("details"); det.append(el("summary", "", `Ver los ${bs.length} boletos (costo, aciertos y premio)`));
      const t = el("table", "ml-tabla pg-res-tabla");
      t.innerHTML = `<thead><tr><th>Boleto</th><th>Costó</th><th>Mejor</th><th>Pagó</th></tr></thead><tbody>${bs.map(b => `<tr><td>${pgTamNom(b.t, b.d)}<br><small class="muted">${b.marcas.map(m => m.length === 1 ? pgLetra(m) : "(" + [...m].map(pgLetra).join("") + ")").join(" ")}</small></td><td>${pgPeso(b.costo)}</td><td>${b.g.mejor}/${P2.length}</td><td class="${b.g.premio > 0 ? "ok" : ""}">${pr ? pgPeso(b.g.premio) : "—"}</td></tr>`).join("")}</tbody>`;
      det.append(t); box.append(det);
      const d3 = el("details"); d3.append(el("summary", "", "Ver partido por partido"));
      d3.append(pgCabeza()); P2.forEach((y, i) => d3.append(pgFila(y, { res: r[i] })));
      box.append(d3);
      p.append(box);
    });
  }
}

// ---- 👤 caritas y perfiles
let avatares = {}, avataresT = 0;
async function cargarAvatares(forzar) {
  if (!forzar && Date.now() - avataresT < 60000) return avatares;
  try { avatares = await api("avatares") || {}; avataresT = Date.now(); } catch (e) {}
  return avatares;
}
const PORTADAS = { cancha: ["Cancha", "linear-gradient(160deg,#0f5132,#1d7a52 60%,#0a3324)"], noche: ["Estadio", "radial-gradient(120% 90% at 50% 0,#1C4C8A,#081B33 70%)"],
  fuego: ["Fuego", "linear-gradient(140deg,#ff7a00,#e0567a 60%,#5a1846)"], oro: ["Oro", "linear-gradient(140deg,#f2c200,#b8860b 60%,#3d2a00)"],
  neon: ["Neón", "linear-gradient(140deg,#0f0c29,#5b2bd3 60%,#39ff14)"], equipo: ["Mi equipo", null] };
const CARITAS = ["😎", "🦁", "🐐", "🔥", "🎯", "🧠", "👑", "🐺", "🦅", "⚡", "🍀", "🤑", "🥶", "🦈", "🐉", "🎩"];
function ponerCara(span, a, nombre) {      // foto > emoji > inicial, con su color
  span.textContent = ""; span.style.backgroundImage = "";
  a = a || {}; nombre = nombre || a.nombre || "?";
  span.style.backgroundColor = a.color || colorDe(nombre);
  span.style.backgroundSize = "cover"; span.style.backgroundPosition = "center";
  if (a.foto && /^data:image\//.test(a.foto)) span.style.backgroundImage = `url("${a.foto}")`;
  else span.textContent = a.emoji || nombre.trim()[0].toUpperCase();
}
let pfDatos = null, pfEdit = null, pfSolicitud = 0, medioGuardando = false;
async function abrirPerfil(uid) {
  if (!uid) return;
  const solicitud = ++pfSolicitud, generacion = sesionGeneracion;
  cargarAvatares();
  const v = $("pf"); v.hidden = false; v.scrollTop = 0; document.body.style.overflow = "hidden";
  cerrarAcom();
  for (const id of ["pf-cam-portada", "pf-cam-av", "pf-editar", "pf-medios"]) $(id).hidden = true;
  $("pf-medios-estado").textContent = "";
  $("pf-editor").hidden = true; $("pf-nombre").textContent = "Cargando…"; ["pf-frase", "pf-bio"].forEach(i => $(i).textContent = "");
  ["pf-chips", "pf-stats", "pf-mejor", "pf-insignias"].forEach(i => $(i).innerHTML = "");
  let recibido;
  try { recibido = await api("perfil_ver", { uid }); } catch (e) {}
  if (solicitud !== pfSolicitud || generacion !== sesionGeneracion) return;
  pfDatos = recibido;
  if (!pfDatos) { $("pf-nombre").textContent = "No encontré ese perfil."; return; }
  pintarPerfil();
}
function pintarPerfilCabeza() {
  const d = pfDatos, pr = d.perfil || {}, eq = d.equipo;
  const port = pr.portada === "equipo" && eq && eq.color ? `linear-gradient(140deg, ${eq.color}, ${eq.color2 || "#000"})` : (PORTADAS[pr.portada] || PORTADAS.cancha)[1];
  $("pf-portada").style.backgroundImage = pr.portada_foto && /^data:image\//.test(pr.portada_foto)
    ? `linear-gradient(180deg, transparent 55%, rgba(0,0,0,.35)), url("${pr.portada_foto}")` : port;
  ponerCara($("pf-av"), { ...pr, foto: d.foto }, d.nombre);
}
function pintarPerfil() {
  const d = pfDatos, pr = d.perfil || {}, st = d.stats || {}, eq = d.equipo;
  const edicionPersonal = Array.isArray(d.capacidades_personales);
  const editarAvatar = d.mio && edicionPersonal && d.capacidades_personales.includes("avatar");
  const editarPortada = d.mio && edicionPersonal && d.capacidades_personales.includes("portada");
  pintarPerfilCabeza();
  $("pf-cam-av").hidden = !d.mio || (edicionPersonal && !editarAvatar);
  $("pf-cam-portada").hidden = !d.mio || (edicionPersonal && !editarPortada);
  $("pf-cam-av").toggleAttribute("data-personal-edit", editarAvatar);
  $("pf-cam-portada").toggleAttribute("data-personal-edit", editarPortada);
  $("pf-medios").hidden = !editarAvatar && !editarPortada;
  $("pf-quitar-avatar").hidden = !editarAvatar || !d.foto;
  $("pf-quitar-portada").hidden = !editarPortada || !pr.portada_foto;
  $("pf-nombre").textContent = d.nombre; $("pf-frase").textContent = pr.frase || ""; $("pf-bio").textContent = pr.bio || "";
  const ch = $("pf-chips"); ch.innerHTML = "";
  if (eq && eq.nombre) { const c = el("span"); if (okUrl(eq.logo)) { const im = el("img"); im.src = eq.logo; im.alt = ""; c.append(im); } c.append("Le va a " + eq.nombre); ch.append(c); }
  ch.append(el("span", "", "Desde " + new Date(d.desde).toLocaleDateString("es-MX", { month: "short", year: "numeric" })));
  const sg = $("pf-stats"); sg.innerHTML = "";
  const pct = st.ganadas + st.perdidas ? Math.round(st.ganadas / (st.ganadas + st.perdidas) * 100) + "%" : "—";
  [[st.cerradas || 0, "apuestas"], [pct, "pegaron"], [st.roi != null ? (st.roi > 0 ? "+" : "") + st.roi + "%" : "—", "rendimiento"],
   [st.racha ? String(st.racha) : "0", "racha actual"], [st.disciplina != null ? st.disciplina + "%" : "—", "con valor"],
   [st.neto != null ? sign(Number(st.neto)) : st.clv != null ? (st.clv > 0 ? "+" : "") + st.clv + "%" : "—", st.neto != null ? "ganancia" : "CLV"]]
    .forEach(([v, t]) => { const x = el("div"); x.append(el("b", "", String(v)), el("small", "", t)); sg.append(x); });
  const mj = $("pf-mejor"); mj.innerHTML = "";
  if (st.mejor) { const c = el("div", "pf-mejor"); c.append(el("small", "", "Su mejor acierto"), el("b", "", `${st.mejor.seleccion} ${aAmericano(Number(st.mejor.cuota))}`));
    if (st.mejor.partido) c.append(el("span", "", st.mejor.partido)); mj.append(c); }
  const ins = $("pf-insignias"); ins.innerHTML = "";
  (d.logros || []).forEach(k => { const l = LOGROS[k]; if (l) { const s = el("span", "", `${l[0]} ${l[1]}`); s.title = l[2]; ins.append(s); } });
  if (!ins.childElementCount) ins.append(el("span", "", "Todavía ninguna"));
  pintarGrid();
  const gr = $("pf-grupo"); gr.innerHTML = "";
  Object.entries(avatares).sort((a, b) => (!!b[1].yo - !!a[1].yo) || a[1].nombre.localeCompare(b[1].nombre)).forEach(([uid, a]) => {
    const bt = el("button"); bt.type = "button"; bt.setAttribute("aria-label", "Ver el perfil de " + a.nombre);
    if (uid === d.uid) bt.setAttribute("aria-current", "true");
    const av = el("span", "avatar"); ponerCara(av, a, a.nombre); bt.append(av, el("span", "n", a.yo ? "Tú" : a.nombre));
    bt.onclick = () => { if (uid !== d.uid) abrirPerfil(uid); }; gr.append(bt);
  });
  const hb = $("pf-historias"); hb.hidden = !d.historias; hb.textContent = `📸 Ver ${d.mio ? "mis" : "sus"} historias (${d.historias})`;
  hb.onclick = () => { const gi = hzGrupos.findIndex(g => g.l[0] && authorUid(g.l[0]) === d.uid); cerrarPerfil(); if (gi >= 0) verHistoria(gi); };
  const permisoTexto = d.mio && edicionPersonal && d.capacidades_personales.includes("perfil_texto");
  $("pf-editar").toggleAttribute("data-personal-edit", permisoTexto);
  $("pf-editar").hidden = !d.mio || (edicionPersonal && !permisoTexto);
}
function pintarGrid() {
  const d = pfDatos, g = $("pf-grid"); g.innerHTML = "";
  $("pf-subir").hidden = !d.mio;
  const lista = d.muro || [];
  if (!lista.length) { g.append(el("div", "vacio", d.mio ? "Sube tus tickets para presumirlos aquí (los ganados… y los perdidos 😅)." : "Todavía no sube tickets.")); return; }
  lista.forEach(t => {
    const b = el("button"); b.type = "button"; b.setAttribute("aria-label", "Ver ticket" + (t.texto ? ": " + t.texto : ""));
    showPostImage(b, t.id, token, { background: true, lazy: true });
    const r = t.apuesta && t.apuesta.resultado;
    if (r) b.append(el("span", "", r === "gana" ? "✅" : r === "pierde" ? "❌" : "➖"));
    if (t.apuesta) b.append(el("small", "", aAmericano(Number(t.apuesta.cuota))));
    b.onclick = () => verTicket(t); g.append(b);
  });
}
function verTicket(t) {
  const v = $("pf-ver"), c = $("pf-ver-c"), pie = $("pf-ver-pie"); c.innerHTML = ""; pie.innerHTML = "";
  const im = el("img"); im.alt = "Ticket"; showPostImage(im, t.id, token); c.append(im);
  if (t.apuesta) c.append(boletoApuesta(t.apuesta));
  if (t.texto) c.append(el("p", "hz-txt", t.texto));
  if (t.link && /^https:\/\//.test(t.link)) { const a = el("a", "hz-link", "🔁 Replicar apuesta ↗"); a.href = t.link; a.target = "_blank"; a.rel = "noopener noreferrer"; c.append(a); }
  c.append(el("small", "", new Date(t.creada).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })));
  const fu = el("button", "", "🔥 " + (t.reacciones || 0)); fu.type = "button";
  fu.onclick = async () => { fu.disabled = true; try { await api("reaccionar", { id: t.id, emoji: "🔥" }); const on = fu.getAttribute("aria-pressed") !== "true";
    t.reacciones = Math.max(0, (t.reacciones || 0) + (on ? 1 : -1)); fu.setAttribute("aria-pressed", String(on)); fu.textContent = "🔥 " + t.reacciones; } catch (e) {} fu.disabled = false; };
  pie.append(fu);
  if (pfDatos.mio && !(t.apuesta && t.apuesta.resultado)) {
    const del = el("button", "", "🗑️ Borrar"); del.type = "button";
    del.onclick = async () => { if (del.dataset.ok !== "1") { del.dataset.ok = "1"; del.textContent = "¿Seguro?"; return; }
      try { await api("bajar", { id: t.id }); v.hidden = true; abrirPerfil(pfDatos.uid); } catch (e) { estado(e.message || "No se pudo borrar."); } };
    pie.append(del);
  }
  v.hidden = false;
}
$("pf-ver-x").addEventListener("click", () => { $("pf-ver").hidden = true; });
$("pf-subir").addEventListener("click", () => abrirNuevaHistoria(null, { donde: "muro" }));
function cerrarPerfil() { pfSolicitud++; cerrarAcom(); $("pf").hidden = true; document.body.style.overflow = ""; }
$("pf-cerrar").addEventListener("click", cerrarPerfil);
$("menu-perfil").addEventListener("click", () => { cerrarMenu(); irA("perfil"); });
$("perfil-abrir").addEventListener("click", () => abrirMiPerfil({ editar: true }));
$("cf-editar").addEventListener("click", () => abrirMiPerfil({ editar: true }));
$("cf-cantidades").addEventListener("click", () => abrirMiPerfil({ editar: true }));
$("cf-bloqueados").addEventListener("click", () => social.person(undefined, "bloqueados"));
$("cf-privacidad").addEventListener("click", async () => {
  await social.person();
  const det = $("nx-social-privacidad");
  if (vista !== "perfil" || det.hidden) return;
  det.open = true;
  det.scrollIntoView({ block: "center" });
  det.querySelector("input")?.focus({ preventScroll: true });
});
// Pestañas de actividad: controles reales que manejan el selector del módulo social (que sigue siendo la fuente de verdad)
(() => {
  const sel = $("nx-social-modo"), caja = $("pf-pestanas"), etiqueta = $("nx-social-secciones");
  [...sel.options].forEach(o => {
    const b = el("button", "", o.textContent.replace("Solicitudes recibidas", "Solicitudes").replace("Buscar personas", "Buscar")); b.type = "button"; b.dataset.modo = o.value;
    b.onclick = () => { if (sel.value === o.value) return; sel.value = o.value; sel.dispatchEvent(new Event("change")); marcar(); };
    caja.append(b);
  });
  const marcar = () => caja.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.modo === sel.value)));
  etiqueta.classList.add("pf-espejo"); etiqueta.setAttribute("aria-hidden", "true"); sel.tabIndex = -1;
  const sync = () => { caja.hidden = etiqueta.hidden; marcar(); };
  new MutationObserver(sync).observe(etiqueta, { attributes: true, attributeFilter: ["hidden"] });
  sel.addEventListener("change", marcar);
  sync();
})();
$("perfil-salir").addEventListener("click", () => $("salir").click());
$("pf-editar").addEventListener("click", () => {
  const pr = pfDatos.perfil || {};
  const edicionPersonal = Array.isArray(pfDatos.capacidades_personales);
  if (edicionPersonal && !pfDatos.capacidades_personales.includes("perfil_texto")) return;
  pfEdit = { emoji: pr.emoji || "", color: pr.color || "", portada: pr.portada || "cancha", foto: pfDatos.foto || null, portada_foto: pr.portada_foto || null };
  $("pf-e-frase").value = pr.frase || ""; $("pf-e-bio").value = pr.bio || ""; $("pf-e-dinero").checked = !!pr.mostrar_dinero;
  $("pf-e-nombre-campo").hidden = !edicionPersonal;
  $("pf-e-nombre").disabled = !edicionPersonal;
  $("pf-e-nombre").value = pfDatos.nombre || "";
  $("pf-e-visual").hidden = $("pf-e-privacidad").hidden = edicionPersonal;
  if (!edicionPersonal) pintarEditor();
  $("pf-editor").hidden = false; setTimeout(() => { if (!$("pf").classList.contains("acomodando")) $("pf-editor").scrollIntoView({ behavior: "smooth" }); }, 50);
});
function pintarEditor() {
  ponerCara($("pf-e-av"), pfEdit, pfDatos.nombre);
  // vista previa en vivo arriba, como en Facebook
  pfDatos = { ...pfDatos, foto: pfEdit.foto, perfil: { ...(pfDatos.perfil || {}), emoji: pfEdit.emoji, color: pfEdit.color, portada: pfEdit.portada, portada_foto: pfEdit.portada_foto } };
  pintarPerfilCabeza();
  $("pf-e-sinportada").hidden = $("pf-e-acomodar").hidden = !pfEdit.portada_foto;
  const em = $("pf-e-emojis"); em.innerHTML = "";
  CARITAS.forEach(c => { const b = el("button", "", c); b.type = "button"; b.setAttribute("aria-pressed", String(pfEdit.emoji === c)); b.onclick = () => { pfEdit.emoji = c; pintarEditor(); }; em.append(b); });
  const co = $("pf-e-colores"); co.innerHTML = "";
  COLORES.forEach(c => { const b = el("button"); b.type = "button"; b.style.background = c; b.setAttribute("aria-label", "Color " + c);
    b.setAttribute("aria-pressed", String(pfEdit.color === c)); b.onclick = () => { pfEdit.color = c; pintarEditor(); }; co.append(b); });
  const po = $("pf-e-portadas"); po.innerHTML = "";
  Object.entries(PORTADAS).forEach(([k, [n, bg]]) => { const b = el("button", "", n); b.type = "button";
    const eq = pfDatos.equipo; b.style.background = bg || (eq && eq.color ? `linear-gradient(140deg, ${eq.color}, ${eq.color2 || "#000"})` : "var(--accent)");
    b.setAttribute("aria-pressed", String(pfEdit.portada === k)); b.onclick = () => { pfEdit.portada = k; pintarEditor(); }; po.append(b); });
}
$("pf-e-foto").addEventListener("change", async () => {
  const f = $("pf-e-foto").files[0]; if (!f) return;
  try { pfEdit.foto = await fotoPerfil(f); pintarEditor(); } catch (e) { estado(e.message || "No se pudo usar esa foto."); }
});
// portada: recorte horizontal 1200×450, liviano
function fotoPortada(file) {
  return new Promise((ok, mal) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onerror = () => mal(new Error("Ese archivo no es una imagen."));
    img.onload = () => {
      const W = 1200, H = 450, r = W / H; let sw = img.width, sh = img.width / r;
      if (sh > img.height) { sh = img.height; sw = sh * r; }
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      c.getContext("2d").drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
      URL.revokeObjectURL(url);
      let q = .78, d = c.toDataURL("image/jpeg", q); while (d.length > 240000 && q > .3) { q -= .08; d = c.toDataURL("image/jpeg", q); }
      d.length > 255000 ? mal(new Error("La portada quedó muy pesada, prueba otra foto.")) : ok(d);
    };
    img.src = url;
  });
}
// ↔️ acomodar la portada: arrastrar y acercar, como en Facebook; al final se recorta a 1200×450
let acom = null;
function acomodarPortada(src, seleccion = null) {
  $("pf").classList.add("acomodando");
  const img = new Image();
  function liberar() { if (src.startsWith("blob:")) URL.revokeObjectURL(src); }
  img.onerror = () => {
    liberar(); $("pf").classList.remove("acomodando");
    if (seleccion && seleccionActual(seleccion)) $("pf-medios-estado").textContent = "Esa imagen no se pudo abrir.";
    else if (!seleccion) estado("Esa imagen no se pudo abrir.");
  };
  img.onload = () => {
    liberar();
    if (seleccion && !seleccionActual(seleccion)) return;
    const cv = $("pf-acom-cv"), caja = $("pf-portada"), dpr = Math.min(2, devicePixelRatio || 1);
    $("pf-acom").hidden = false; $("pf").classList.add("acomodando");
    cv.width = Math.round(caja.clientWidth * dpr); cv.height = Math.round(caja.clientHeight * dpr);
    acom = { img, s0: Math.max(cv.width / img.width, cv.height / img.height), z: 1, x: 0, y: 0, seleccion };
    $("pf-acom-ok").textContent = seleccion ? "Guardar portada" : "Listo";
    $("pf-acom-zoom").value = 1; dibujarAcom();
  };
  img.src = src;
}
function limitesAcom(W, H) {           // que la foto siempre tape toda la portada
  const s = acom.s0 * acom.z, w = acom.img.width * s, h = acom.img.height * s;
  acom.x = Math.max(-(w - W) / 2, Math.min((w - W) / 2, acom.x)); acom.y = Math.max(-(h - H) / 2, Math.min((h - H) / 2, acom.y));
  return { s, w, h };
}
function dibujarAcom() {
  const cv = $("pf-acom-cv"), c = cv.getContext("2d"), W = cv.width, H = cv.height, { w, h } = limitesAcom(W, H);
  c.clearRect(0, 0, W, H); c.drawImage(acom.img, (W - w) / 2 + acom.x, (H - h) / 2 + acom.y, w, h);
}
(() => {
  const cv = $("pf-acom-cv"), pts = new Map(); let d0 = 0, z0 = 1;
  const k = () => cv.width / cv.clientWidth;
  cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = acom.z; } });
  cv.addEventListener("pointermove", e => {
    if (!acom || !pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; acom.z = Math.max(1, Math.min(3, z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / (d0 || 1))); $("pf-acom-zoom").value = acom.z; }
    else { acom.x += (e.clientX - prev[0]) * k(); acom.y += (e.clientY - prev[1]) * k(); }
    dibujarAcom();
  });
  const fin = e => { pts.delete(e.pointerId); };
  cv.addEventListener("pointerup", fin); cv.addEventListener("pointercancel", fin);
  cv.addEventListener("wheel", e => { if (!acom) return; e.preventDefault(); acom.z = Math.max(1, Math.min(3, acom.z * (e.deltaY < 0 ? 1.08 : .93))); $("pf-acom-zoom").value = acom.z; dibujarAcom(); }, { passive: false });
  $("pf-acom-zoom").addEventListener("input", () => { if (acom) { acom.z = Number($("pf-acom-zoom").value); dibujarAcom(); } });
})();
function cerrarAcom() { $("pf-acom").hidden = true; $("pf").classList.remove("acomodando"); acom = null; }
$("pf-acom-no").addEventListener("click", cerrarAcom);
$("pf-acom-ok").addEventListener("click", () => {
  if (!acom) return;
  const { seleccion } = acom;
  const cv = $("pf-acom-cv"), W = cv.width, H = cv.height, { w, h } = limitesAcom(W, H), O = 1200 / W;
  const o = document.createElement("canvas"); o.width = 1200; o.height = seleccion ? 450 : Math.round(H * O);
  const c = o.getContext("2d"); c.fillStyle = "#000"; c.fillRect(0, 0, o.width, o.height);
  c.drawImage(acom.img, ((W - w) / 2 + acom.x) * O, ((H - h) / 2 + acom.y) * O, w * O, h * O);
  let q = .8, d = o.toDataURL("image/jpeg", q); while (d.length > 240000 && q > .3) { q -= .08; d = o.toDataURL("image/jpeg", q); }
  if (d.length > (seleccion ? 253359 : 255000)) { estado("La portada quedó muy pesada, prueba otra foto."); return; }
  if (seleccion) {
    cerrarAcom();
    void guardarMedioPersonal("portada", () => d, seleccion);
    return;
  }
  pfEdit.portada_foto = d; cerrarAcom(); pintarEditor();
  estado("Así quedó tu portada. Toca Guardar abajo para que la vean todos."); setTimeout(() => estado(""), 4000);
});
$("pf-e-acomodar").addEventListener("click", () => { if (pfEdit && pfEdit.portada_foto) { $("pf").scrollTop = 0; acomodarPortada(pfEdit.portada_foto); } });
$("pf-e-portada-foto").addEventListener("change", () => {
  const f = $("pf-e-portada-foto").files[0]; if (!f) return;
  $("pf").scrollTop = 0; acomodarPortada(URL.createObjectURL(f)); $("pf-e-portada-foto").value = "";
});
$("pf-e-sinportada").addEventListener("click", () => { pfEdit.portada_foto = null; $("pf-e-portada-foto").value = ""; pintarEditor(); });
// atajos de cámara sobre la portada y la foto (como Facebook): abren el editor ya con la foto puesta
async function atajoFoto(input, campo, fn) {
  const f = input.files[0]; if (!f) return;
  if ($("pf-editor").hidden) $("pf-editar").click();
  try { pfEdit[campo] = await fn(f); pintarEditor(); estado("Revisa cómo quedó y toca Guardar."); setTimeout(() => estado(""), 3500); }
  catch (e) { estado(e.message); }
  input.value = "";
}
$("pf-in-portada").addEventListener("change", () => {
  const f = $("pf-in-portada").files[0]; if (!f) return;
  if (Array.isArray(pfDatos?.capacidades_personales)) {
    const seleccion = seleccionarMedio("portada");
    if (seleccion) { $("pf").scrollTop = 0; acomodarPortada(URL.createObjectURL(f), seleccion); }
    $("pf-in-portada").value = "";
    return;
  }
  if ($("pf-editor").hidden) $("pf-editar").click();
  $("pf").scrollTop = 0; acomodarPortada(URL.createObjectURL(f)); $("pf-in-portada").value = "";
});
$("pf-in-av").addEventListener("change", () => {
  const input = $("pf-in-av");
  if (!Array.isArray(pfDatos?.capacidades_personales)) return atajoFoto(input, "foto", fotoPerfil);
  const f = input.files[0], seleccion = seleccionarMedio("avatar");
  input.value = "";
  if (f && seleccion) void guardarMedioPersonal("avatar", () => fotoPerfil(f), seleccion);
});

function seleccionarMedio(op) {
  if (medioGuardando || !pfDatos?.mio || !pfDatos.capacidades_personales?.includes(op)) return null;
  return { uid: pfDatos.uid, solicitud: pfSolicitud, generacion: sesionGeneracion };
}
function seleccionActual(seleccion) {
  return pfSolicitud === seleccion.solicitud && sesionGeneracion === seleccion.generacion && !$("pf").hidden;
}
async function guardarMedioPersonal(op, preparar, seleccion) {
  if (medioGuardando || !seleccionActual(seleccion)) return;
  medioGuardando = true;
  const mensaje = $("pf-medios-estado");
  const controles = ["pf-in-av", "pf-in-portada", "pf-quitar-avatar", "pf-quitar-portada"].map($);
  controles.forEach(control => control.disabled = true);
  mensaje.textContent = "Guardando…";
  try {
    const imagen = await preparar();
    if (!seleccionActual(seleccion)) return;
    await api(op, { imagen });
    if (seleccionActual(seleccion)) {
      await abrirPerfil(seleccion.uid);
      if (pfSolicitud === seleccion.solicitud + 1 && !$("pf").hidden) mensaje.textContent = "Guardado en tu perfil de Nexo.";
    }
  } catch (error) {
    if (seleccionActual(seleccion)) mensaje.textContent = error.message || "No se pudo guardar la imagen.";
  } finally {
    controles.forEach(control => control.disabled = false);
    medioGuardando = false;
  }
}
for (const tipo of ["avatar", "portada"]) {
  $("pf-quitar-" + tipo).addEventListener("click", () => {
    const seleccion = seleccionarMedio(tipo);
    if (seleccion) void guardarMedioPersonal(tipo, () => null, seleccion);
  });
}
$("pf-e-cancelar").addEventListener("click", () => { if (pfDatos) abrirPerfil(pfDatos.uid); });
$("pf-e-sinfoto").addEventListener("click", () => { pfEdit.foto = null; $("pf-e-foto").value = ""; pintarEditor(); });

$("pf-editor").addEventListener("submit", async e => {
  e.preventDefault(); $("pf-e-guardar").disabled = true;
  try {
    const datos = { frase: $("pf-e-frase").value, bio: $("pf-e-bio").value };
    if (Array.isArray(pfDatos.capacidades_personales)) {
      const nombre = $("pf-e-nombre").value.trim();
      await api("perfil_texto", { perfil: { ...datos, nombre } });
      if (perfil) perfil.nombre = nombre;
    } else {
      await api("perfil_editar", { perfil: { ...pfEdit, ...datos, mostrar_dinero: $("pf-e-dinero").checked } });
    }
    await cargarAvatares(true); await abrirPerfil(pfDatos.uid); estado("✓ Perfil guardado"); setTimeout(() => estado(""), 2500);
    pintarHistorias(hzDatos); firmaFeed = "";
  } catch (err) { estado(err.message || "No se pudo guardar tu perfil."); }
  $("pf-e-guardar").disabled = false;
});
// foto de perfil: cuadrada, 240 px, liviana
function fotoPerfil(file) {
  return new Promise((ok, mal) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onerror = () => mal(new Error("Ese archivo no es una imagen."));
    img.onload = () => {
      const lado = Math.min(img.width, img.height), c = document.createElement("canvas"); c.width = c.height = 240;
      c.getContext("2d").drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 240, 240);
      URL.revokeObjectURL(url);
      let q = .8, d = c.toDataURL("image/jpeg", q); while (d.length > 85000 && q > .3) { q -= .1; d = c.toDataURL("image/jpeg", q); }
      d.length > 88000 ? mal(new Error("La foto quedó muy pesada, prueba otra.")) : ok(d);
    };
    img.src = url;
  });
}

let firmaFeed = "";
// tarjeta de una apuesta compartida
function tarjetaApuesta(a) {
  const r = a.resultado || "pend", c = el("div", "ap-card " + r);
  if (a.partido) c.append(el("div", "ap-par", (a.liga ? a.liga + " · " : "") + a.partido));
  c.append(el("div", "ap-sel", a.seleccion || "Apuesta"));
  const f = el("div", "ap-fila");
  f.append(el("span", "ap-mo", aAmericano(Number(a.cuota))));
  if (a.casa) f.append(el("span", "", "en " + a.casa));
  if (a.monto != null) f.append(el("span", "", "· " + fmt(Number(a.monto))));
  c.append(f, etiquetasApuesta(a));
  return c;
}
function etiquetasApuesta(a) {
  const r = a.resultado || "pend", t = el("div", "ap-fila est");
  t.append(el("span", "ap-tag " + (r === "gana" ? "ok" : r === "pierde" ? "no" : ""),
    a.cobro != null ? "💵 La cerró antes" : r === "gana" ? "✅ Pegó" : r === "pierde" ? "❌ Falló" : r === "nula" ? "➖ Nula" : "⏳ En juego"));
  if (a.valor === true) t.append(el("span", "ap-tag ok", "✅ Con valor"));
  else if (a.valor === false) t.append(el("span", "ap-tag no", "⚠️ Abajo del mínimo"));
  else if (a.cartera && a.cartera !== "bot") t.append(el("span", "ap-tag", "🎲 Por su cuenta"));
  if (a.marcador) t.append(el("span", "", "🏁 " + a.marcador));
  return t;
}
function boletoApuesta(a) {          // la apuesta en grande, como boleto, para la historia
  const c = el("div", "hz-boleto"), r = a.resultado;
  if (r === "gana" || r === "pierde") c.append(el("span", "sello " + r, r === "gana" ? "PEGÓ" : "FALLÓ"));
  if (a.partido) c.append(el("div", "par", (a.liga ? a.liga + " · " : "") + a.partido));
  c.append(el("div", "sel", a.seleccion || "Apuesta"), el("div", "mo", aAmericano(Number(a.cuota))));
  c.append(el("div", "casa", [a.casa ? "en " + a.casa : "", a.monto != null ? "apostó " + fmt(Number(a.monto)) : ""].filter(Boolean).join(" · ")));
  c.append(el("hr"), etiquetasApuesta(a));
  return c;
}
const colorDe = n => { let h = 0; for (const ch of n || "") h = (h * 31 + ch.charCodeAt(0)) % 360; return `hsl(${h} 55% 42%)`; };

// ---- 📸 historias de 24 h ("qué estamos apostando")
let hzDatos = [], hzGrupos = [], hzG = 0, hzI = 0, hzTimer = null, hzNueva = null, hzFoto = null;
const hzVistas = () => { try { return JSON.parse(localStorage.getItem("hz-vistas")) || []; } catch (e) { return []; } };
function hzMarcar(id) { try { const v = hzVistas(); if (!v.includes(id)) { v.push(id); localStorage.setItem("hz-vistas", JSON.stringify(v.slice(-300))); } } catch (e) {} }
async function cargarHistorias() {
  if (!token) return;
  await cargarAvatares();
  try { pintarHistorias((await api("feed")).filter(p => p.historia)); } catch (e) {}
}
function pintarHistorias(lista) {
  hzDatos = lista;
  const porAutor = new Map();
  lista.slice().sort((a, b) => Date.parse(a.creada) - Date.parse(b.creada)).forEach(p => {
    const k = p.mio ? "__yo" : authorUid(p) || "historia:" + p.id; if (!porAutor.has(k)) porAutor.set(k, []); porAutor.get(k).push(p); });
  const vistas = hzVistas();
  hzGrupos = [...porAutor.entries()].map(([k, l]) => ({ k, autor: l[0].mio ? "Tú" : l[0].autor, l, nueva: l.some(p => !vistas.includes(p.id)) }))
    .sort((a, b) => (a.k === "__yo" ? -1 : b.k === "__yo" ? 1 : (b.nueva - a.nueva) || (Date.parse(b.l.at(-1).creada) - Date.parse(a.l.at(-1).creada))));
  document.querySelectorAll("[data-hz]").forEach(cont => {
    cont.innerHTML = "";
    const mas = el("button", "hz-burb mas"); mas.type = "button"; mas.setAttribute("aria-label", "Subir una historia");
    const am = el("span", "hz-aro"), amc = el("span"); amc.append(iconoSvg("mas")); am.append(amc); mas.append(am, el("span", "hz-n", "Tu historia")); mas.onclick = () => abrirNuevaHistoria(null);
    cont.append(mas);
    hzGrupos.forEach((g, gi) => {
      const b = el("button", "hz-burb" + (g.nueva ? "" : " vista")); b.type = "button"; b.setAttribute("aria-label", `Ver historias de ${g.autor}`);
      const aro = el("span", "hz-aro"), cara = el("span"); ponerCara(cara, avatares[authorUid(g.l[0])], g.autor);
      const ult = g.l.at(-1).apuesta;
      if (ult && ult.resultado) { const r = el("span", "hz-res " + ult.resultado); r.append(iconoSvg(ult.resultado === "gana" ? "check" : ult.resultado === "pierde" ? "cerrar" : "info"));
        r.setAttribute("aria-hidden", "true"); aro.append(r); b.setAttribute("aria-label", `Ver historias de ${g.autor}`); }
      aro.append(cara); b.append(aro, el("span", "hz-n", g.autor));
      b.onclick = () => verHistoria(gi);
      cont.append(b);
    });
    if (cont.id !== "hz-global") cont.hidden = false;
  });
  hzActualizarGlobal();
  // vienes de una notificación de historia: se abre esa directo
  if (hzPendiente) {
    const gi = hzGrupos.findIndex(g => g.l.some(p => Number(p.id) === hzPendiente));
    hzPendiente = null;
    if (gi >= 0) setTimeout(() => verHistoria(gi), 200);
  }
}
// barra de historias arriba de TODA la app: se ve si hay historias nuevas; si ya las viste se esconde
// y vuelve a salir al deslizar hacia abajo estando hasta arriba (como "jalar para actualizar").
let hzAbierto = false, hzCargadas = 0, hzPendiente = null;
function hzActualizarGlobal() {
  const nuevas = hzGrupos.some(g => g.nueva && g.k !== "__yo");
  // Nexo: las historias viven en Inicio y Comunidad. En el resto de pantallas la barra global solo
  // aparece al jalar hacia abajo (o con la rueda) y las nuevas se anuncian con un punto en Comunidad.
  const g = $("hz-global"), ver = !!(listo && token && hzAbierto);
  if (g.hidden === ver) g.hidden = !ver;
  const nav = document.querySelector('#v2-nav [data-v2="comunidad"]');
  if (nav) { nav.classList.toggle("hay-nuevo", !!(listo && token && nuevas)); nav.setAttribute("aria-label", nuevas ? "Comunidad, hay historias nuevas" : "Comunidad"); }
  // escondida: queda una pastillita para volver a abrirlas con un toque (solo tras haberla abierto)
  const m = $("hz-mini"); m.hidden = true;
  if (!m.hidden) {
    m.innerHTML = "";
    if (hzGrupos.length) {
      const c = el("span", "caritas");
      hzGrupos.slice(0, 4).forEach(gr => { const a = el("span", "avatar"); ponerCara(a, avatares[authorUid(gr.l[0])], gr.autor); c.append(a); });
      m.append(c, `Historias (${hzGrupos.reduce((n, gr) => n + gr.l.length, 0)})`, el("small", "", "ya vistas"), iconoSvg("chevron", "ico abajo"));
    } else m.append(iconoSvg("historia"), "Sube tu historia", iconoSvg("chevron", "ico abajo"));
  }
}
$("hz-mini").addEventListener("click", () => { hzAbierto = true; hzActualizarGlobal(); hzRefrescar(true); });
function hzRefrescar(forzar) { if (!listo) return; if (forzar || Date.now() - hzCargadas > 60000) { hzCargadas = Date.now(); cargarHistorias(); } }
(() => {
  let y0 = null, jalado = 0;
  const jala = $("hz-jala");
  const soltar = () => { jala.style.transition = "transform .25s, opacity .25s"; jala.style.transform = ""; jala.style.opacity = ""; y0 = null; };
  addEventListener("touchstart", e => { y0 = window.scrollY <= 0 && $("hz-global").hidden && listo ? e.touches[0].clientY : null; jalado = 0; jala.style.transition = "none"; }, { passive: true });
  addEventListener("touchmove", e => {
    if (y0 == null) return;
    jalado = e.touches[0].clientY - y0;
    if (jalado > 0) { const k = Math.min(1, jalado / 90); jala.style.transform = `translateY(${-60 + k * 90}px) rotate(${k * 180}deg)`; jala.style.opacity = k; }
  }, { passive: true });
  addEventListener("touchend", () => {
    if (y0 != null && jalado > 90) { hzAbierto = true; hzActualizarGlobal(); $("refrescar").click(); try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} }
    soltar();
  });
  addEventListener("wheel", e => { if (window.scrollY <= 0 && e.deltaY < -40 && $("hz-global").hidden && listo) { hzAbierto = true; hzActualizarGlobal(); hzRefrescar(true); } }, { passive: true });
  // al bajar en la página, si ya no hay nada nuevo, se vuelve a esconder
  addEventListener("scroll", () => { if (hzAbierto && window.scrollY > 260 && !hzGrupos.some(g => g.nueva && g.k !== "__yo")) { hzAbierto = false; hzActualizarGlobal(); } }, { passive: true });
  setInterval(() => { if (!document.hidden) hzRefrescar(true); }, 120000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) hzRefrescar(); });
})();
let ultimoToque = null;
document.addEventListener("pointerdown", e => { ultimoToque = { x: e.clientX, y: e.clientY, t: Date.now(), el: e.target }; }, { capture: true, passive: true });
function verHistoria(gi, i = null) {
  hzG = gi; const g = hzGrupos[gi]; if (!g) return cerrarHistoria();
  if (i == null) { const v = hzVistas(); i = Math.max(0, g.l.findIndex(p => !v.includes(p.id))); }
  hzI = i; const p = g.l[i]; if (!p) return verHistoria(gi + 1, 0);
  hzMarcar(p.id);
  const vis = $("hz-visor");
  if (vis.hidden) {
    const o = ultimoToque && Date.now() - ultimoToque.t < 1500 ? ultimoToque : { x: innerWidth / 2, y: innerHeight / 3 };
    vis.style.setProperty("--hz-ox", o.x + "px"); vis.style.setProperty("--hz-oy", o.y + "px");
    vis.classList.remove("abriendo"); void vis.offsetWidth; vis.classList.add("abriendo");
  }
  vis.hidden = false; vis.classList.remove("pausa"); document.body.style.overflow = "hidden";
  const bar = $("hz-barras"); bar.innerHTML = "";
  g.l.forEach((_, k) => { const t = el("i", k < i ? "ya" : k === i ? "ahora" : ""); t.append(el("b")); bar.append(t); });
  const uid = authorUid(p);
  ponerCara($("hz-av"), avatares[uid], g.autor);
  $("hz-autor").textContent = g.autor; $("hz-hace").textContent = hace(Date.parse(p.creada));
  $("hz-av").onclick = $("hz-autor").onclick = uid ? () => { cerrarHistoria(); abrirPerfil(uid); } : null;
  const cu = $("hz-cuerpo"); cu.innerHTML = "";
  if (p.apuesta) cu.append(boletoApuesta(p.apuesta));
  if (p.foto) { const im = el("img"); im.alt = "Captura de la apuesta"; showPostImage(im, p.id, token); cu.append(im); }
  if (p.texto) cu.append(el("p", "hz-txt", p.texto));
  if (p.link && /^https:\/\//.test(p.link)) { const a = el("a", "hz-link", "🔁 Replicar apuesta ↗"); a.href = p.link; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.onclick = ev => { ev.stopPropagation(); clearTimeout(hzTimer); }; cu.append(a); }
  const pie = $("hz-pie"); pie.innerHTML = "";
  if (uid) {
    const vp = el("button", "", p.mio ? "Mi perfil" : "Perfil");
    vp.type = "button";
    vp.onclick = ev => { ev.stopPropagation(); cerrarHistoria(); abrirPerfil(uid); };
    pie.append(vp);
  }
  ["🔥", "👍", "😂"].forEach(e => {
    const n = (p.reacciones || {})[e] || 0, b = el("button", "", n ? `${e} ${n}` : e); b.type = "button";
    b.setAttribute("aria-pressed", String((p.mias || []).includes(e)));
    b.onclick = async ev => { ev.stopPropagation(); b.disabled = true;
      try { await api("reaccionar", { id: p.id, emoji: e }); const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on));
        p.reacciones = { ...(p.reacciones || {}), [e]: Math.max(0, n + (on ? 1 : -1)) }; p.mias = on ? [...(p.mias || []), e] : (p.mias || []).filter(x => x !== e);
        b.textContent = p.reacciones[e] ? `${e} ${p.reacciones[e]}` : e; } catch (er) {} b.disabled = false; };
    pie.append(b);
  });
  if (p.mio && !(p.apuesta && p.apuesta.resultado)) {
    const del = el("button", "", "🗑️"); del.type = "button"; del.setAttribute("aria-label", "Borrar mi historia");
    del.onclick = async ev => { ev.stopPropagation(); if (del.dataset.ok !== "1") { del.dataset.ok = "1"; del.textContent = "¿Borrar?"; $("hz-visor").classList.add("pausa"); clearTimeout(hzTimer); return; }
      try { await api("bajar", { id: p.id }); } catch (er) {} cerrarHistoria(); cargarHistorias(); };
    pie.append(del);
  }
  const dur = p.apuesta || p.foto ? 7000 : 5000;
  vis.style.setProperty("--hz-dur", dur + "ms");
  clearTimeout(hzTimer); hzTimer = setTimeout(sigHistoria, dur);
}
function sigHistoria() { const g = hzGrupos[hzG]; if (g && hzI + 1 < g.l.length) verHistoria(hzG, hzI + 1); else if (hzG + 1 < hzGrupos.length) verHistoria(hzG + 1); else cerrarHistoria(); }
function antHistoria() { if (hzI > 0) verHistoria(hzG, hzI - 1); else if (hzG > 0) verHistoria(hzG - 1, 0); else verHistoria(hzG, 0); }
function cerrarHistoria() { clearTimeout(hzTimer); $("hz-visor").hidden = true; document.body.style.overflow = ""; pintarHistorias(hzDatos); }
$("hz-sig").addEventListener("click", sigHistoria); $("hz-ant").addEventListener("click", antHistoria); $("hz-cerrar").addEventListener("click", cerrarHistoria);
// mantener presionado = pausa
["hz-sig", "hz-ant"].forEach(id => {
  let t0 = 0;
  $(id).addEventListener("pointerdown", () => { t0 = Date.now(); $("hz-visor").classList.add("pausa"); clearTimeout(hzTimer); });
  $(id).addEventListener("pointerup", ev => { if (Date.now() - t0 > 350) { ev.preventDefault(); $("hz-visor").classList.remove("pausa"); hzTimer = setTimeout(sigHistoria, 2500); } });
});
document.addEventListener("keydown", e => { if ($("hz-visor").hidden) return;
  if (e.key === "Escape") cerrarHistoria(); else if (e.key === "ArrowRight") sigHistoria(); else if (e.key === "ArrowLeft") antHistoria(); });
// nueva historia: desde 📢 en la Bitácora (apuesta registrada) o desde "+" (captura o texto)
let hzLink = null, hzDonde = "historia";
function ponerDonde(d) {
  hzDonde = d;
  document.querySelectorAll("#hz-donde [data-d]").forEach(x => x.setAttribute("aria-selected", String(x.dataset.d === d)));
  $("hz-n-ayuda").textContent = d === "muro" ? "Se queda en tu perfil como foto, para presumirla. Sube la captura del ticket." : "Dura 24 horas. Si es una apuesta registrada, se califica sola cuando termine el partido.";
  $("hz-subir").textContent = d === "muro" ? "Subir a mi perfil" : "Subir historia";
}
document.querySelectorAll("#hz-donde [data-d]").forEach(x => x.addEventListener("click", () => ponerDonde(x.dataset.d)));
function abrirNuevaHistoria(b, extra = {}) {
  ponerDonde(extra.donde || "historia");
  hzNueva = b; hzFoto = extra.foto || null; hzLink = extra.link || null; $("hz-foto").value = ""; $("hz-texto").value = extra.texto || "";
  const pv = $("hz-prev"); pv.innerHTML = "";
  if (hzFoto) { const im = el("img"); im.src = hzFoto; im.alt = "Vista previa"; pv.append(im); }
  if (hzLink) pv.append(el("p", "hint", "🔗 Con link para que la repliquen"));
  if (b) pv.append(tarjetaApuesta({ partido: b.partido, seleccion: b.seleccion, cuota: b.cuotaOrig || b.cuota, casa: b.casa, liga: b.liga, cartera: b.cartera,
    resultado: b.resultado === "pendiente" ? null : b.resultado, marcador: b.marcador, cobro: b.cobro, valor: b.prob ? (b.cuotaOrig || b.cuota) * b.prob >= 1.03 : null }));
  $("hz-monto-l").hidden = !b; $("hz-monto").checked = false;
  if (b) $("hz-monto-t").textContent = `Mostrar cuánto aposté (${fmt(b.montoOrig || b.monto)})`;
  $("hz-foto-l").firstChild.textContent = b ? "📷 Agregar captura del boleto (opcional)" : "📷 Subir captura del boleto";
  $("hz-texto").placeholder = b ? "¿Por qué la jugaste? (opcional)" : "Escribe qué estás jugando…";
  $("hz-nueva").hidden = false;
}
$("hz-cancelar").addEventListener("click", () => { $("hz-nueva").hidden = true; hzNueva = null; hzFoto = null; });
$("hz-foto").addEventListener("change", async () => {
  const f = $("hz-foto").files[0]; if (!f) return;
  try { hzFoto = await comprimir(f); const pv = $("hz-prev"); pv.querySelectorAll("img").forEach(x => x.remove()); const im = el("img"); im.src = hzFoto; im.alt = "Vista previa"; pv.append(im); }
  catch (e) { estado(e.message); hzFoto = null; }
});
$("hz-form").addEventListener("submit", async e => {
  e.preventDefault();
  const texto = $("hz-texto").value.trim();
  if (hzDonde === "muro" && !hzFoto) { estado("📷 Para tu perfil sube la foto del ticket."); return; }
  if (!hzNueva && !hzFoto && !texto) { estado("Sube una captura o escribe algo para tu historia."); return; }
  $("hz-subir").disabled = true;
  try {
    await api("publicar", { texto, imagen: hzFoto, link: hzLink, historia: hzDonde === "historia", muro: hzDonde === "muro", apuesta_id: hzNueva ? hzNueva.id : null, mostrar_monto: !!(hzNueva && $("hz-monto").checked) });
    $("hz-nueva").hidden = true; hzNueva = null; hzFoto = null;
    estado(hzDonde === "muro" ? "🎟️ Listo, ya está en tu perfil." : "📸 Listo, ya está en tu historia por 24 horas."); setTimeout(() => estado(""), 3500);
    if (hzDonde === "muro" && !$("pf").hidden && pfDatos) abrirPerfil(pfDatos.uid); else await cargarHistorias();
  } catch (err) { estado(err.message || "No se pudo subir la historia."); }
  $("hz-subir").disabled = false;
});
function compartirApuesta(b) { abrirNuevaHistoria(b); }

// ---- 📤 llegó algo desde "Compartir" de otra app (Draftea, Caliente, galería…)
let cmpDatos = null;
async function revisarCompartido() {
  const share = new URLSearchParams(location.search).get("compartido");
  if (share === "error") return estado("No se pudo recibir el contenido. Vuelve a compartirlo desde la otra aplicación.");
  if (share !== "1" || !("caches" in window)) return;
  history.replaceState(null, "", location.pathname + location.hash);
  try {
    const c = await caches.open("compartido"), m = await c.match("/compartido/meta"); if (!m) return;
    const meta = await m.json(), archivos = [];
    if (!Number.isFinite(meta.t) || Math.abs(Date.now()-meta.t)>300000) {
      await caches.delete("compartido");
      return estado("El contenido compartido caducó. Vuelve a compartirlo para continuar.");
    }
    for (let i = 0; i < (meta.n || (meta.img ? 1 : 0)); i++) {
      const r = await c.match("/compartido/img/" + i) || (i === 0 ? await c.match("/compartido/img") : null);
      if (r) { const bl = await r.blob(); archivos.push(new File([bl], `boleto-${i + 1}.jpg`, { type: bl.type || "image/jpeg" })); }
      await c.delete("/compartido/img/" + i);
    }
    await c.delete("/compartido/meta"); await c.delete("/compartido/img");
    const archivo = archivos[0] || null, foto = archivo ? await comprimir(archivo) : null;
    const link = ((meta.texto || "").match(/https:\/\/\S+/) || [null])[0];
    const texto = (meta.texto || "").replace(/https:\/\/\S+/g, "").replace(/¡Mira esta apuesta! Replícala aquí:?/i, "").trim();
    cmpDatos = { foto, archivo, archivos, link, texto };
    const pv = $("cmp-prev"); pv.innerHTML = "";
    if (foto) { const im = el("img"); im.src = foto; im.alt = "Tu boleto"; pv.append(im); }
    if (link) pv.append(el("p", "hint", "🔗 " + link.slice(0, 60) + (link.length > 60 ? "…" : "")));
    $("cmp-registrar").hidden = !archivo;
    $("cmp-registrar").textContent = archivos.length > 1 ? `📝 Registrar los ${archivos.length} boletos en mi Bitácora` : "📝 Registrarla en mi Bitácora (en juego o ya terminada)";
    if (archivos.length > 1) pv.append(el("p", "hint", `📚 ${archivos.length} capturas. Para registrarlas te las voy pasando una por una.`));
    $("cmp").hidden = false;
  } catch (e) { estado("No pude leer lo que compartiste. Intenta de nuevo."); }
}
$("cmp-cancelar").addEventListener("click", () => { $("cmp").hidden = true; cmpDatos = null; });
$("cmp-historia").addEventListener("click", () => { $("cmp").hidden = true; abrirNuevaHistoria(null, { foto: cmpDatos.foto, link: cmpDatos.link, texto: cmpDatos.texto }); });
$("cmp-muro").addEventListener("click", () => { $("cmp").hidden = true; abrirNuevaHistoria(null, { foto: cmpDatos.foto, link: cmpDatos.link, texto: cmpDatos.texto, donde: "muro" }); });
$("cmp-chat").addEventListener("click", () => {
  $("cmp").hidden = true; irA("comunidad");
  if (cmpDatos.foto) { fotoData = cmpDatos.foto; $("p-mini-img").src = fotoData; $("p-mini-txt").textContent = Math.round(fotoData.length * .75 / 1024) + " KB"; $("p-mini").hidden = false; }
  if (cmpDatos.link) $("p-link").value = cmpDatos.link; if (cmpDatos.texto) $("p-texto").value = cmpDatos.texto;
  setTimeout(() => $("pub").scrollIntoView({ behavior: "smooth", block: "end" }), 300);
});
// cola de boletos para registrar (cuando compartes varias capturas de una vez)
let colaBoletos = [], colaTotal = 0;
function leerBoletoArchivo(f) {
  try { const dt = new DataTransfer(); dt.items.add(f); $("f-foto").files = dt.files; $("f-foto").dispatchEvent(new Event("change", { bubbles: true })); }
  catch (e) { estado("Toca 📷 Llenar con foto del boleto y elige la captura."); }
}
function siguienteDeCola() {
  const n = $("f-cola");
  if (!colaBoletos.length) { if (colaTotal > 1 && !n.hidden) { n.textContent = `🎉 Listo, registraste los ${colaTotal} boletos.`; setTimeout(() => { n.hidden = true; }, 5000); } colaTotal = 0; return; }
  const f = colaBoletos.shift();
  n.hidden = false; n.textContent = `📚 Boleto ${colaTotal - colaBoletos.length} de ${colaTotal}. Revisa, marca si ganó o perdió y guarda. (${colaBoletos.length ? "Luego sigue el siguiente." : "Es el último."})`;
  $("f").scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => leerBoletoArchivo(f), 300);
}
$("cmp-registrar").addEventListener("click", () => {
  $("cmp").hidden = true; irA("normal");
  colaBoletos = [...(cmpDatos.archivos || [cmpDatos.archivo])].filter(Boolean); colaTotal = colaBoletos.length;
  setTimeout(siguienteDeCola, 400);
});
// Older feed responses omit the public uid. Only link an unambiguous name.
function authorUid(post) {
  if (post.uid) return post.uid;
  const candidates = Object.entries(avatares).filter(([, avatar]) => post.mio ? avatar.yo : avatar.nombre === post.autor);
  return candidates.length === 1 ? candidates[0][0] : null;
}

// Tipo de publicación: se deduce del contenido (no hay campo en el servidor) y se muestra con texto, no solo con color.
const TIPOS_PUB = { jugada: ["Jugada", "boleto"], foto: ["Foto", "camara"], noticia: ["Noticia compartida", "noticias"], analisis: ["Análisis", "grafica"], opinion: ["Opinión", "comunidad"] };
function tipoPublicacion(p) {
  if (p.apuesta) return "jugada";
  if (p.foto) return "foto";
  if (p.link && /^https:\/\//.test(p.link)) return "noticia";
  return (p.texto || "").length > 220 ? "analisis" : "opinion";
}
const dominio = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
function pintarFeed(todo) {
  pintarHistorias(todo.filter(p => p.historia));
  const lista = todo.filter(p => !p.historia);
  const firma = JSON.stringify(lista.map(p => [p.id, p.texto, p.link, p.foto, p.reacciones, p.mias, p.apuesta && p.apuesta.resultado]));
  if (firma === firmaFeed && $("feed").childElementCount) return;      // nada nuevo: no redibujar
  firmaFeed = firma;
  const cont = $("feed"), abajo = window.innerHeight + window.scrollY >= document.body.scrollHeight - 80;
  cont.innerHTML = "";
  if (!lista.length) { cont.append(el("p", "empty", "Todavía no hay publicaciones. Comparte tu primer análisis deportivo.")); return; }
  lista.forEach(p => {
    const m = el("div", "msg" + (p.mio ? " mio" : "")), tipo = tipoPublicacion(p);
    m.dataset.tipo = tipo;
    const cab = el("div", "cabeza");
    const uid = authorUid(p);
    const av = el(uid ? "button" : "span", "avatar");
    ponerCara(av, avatares[uid], p.autor);
    if (uid) {
      av.type = "button";
      av.setAttribute("aria-label", "Ver perfil de " + p.autor);
      av.onclick = () => abrirPerfil(uid);
    }
    const q = el("div", "quien-pub"); const b = el("b", "", p.mio ? "Tú" : p.autor);
    const t = el("time", "", hace(Date.parse(p.creada))); t.dateTime = p.creada; q.append(b, t);
    const etq = el("span", "pub-tipo"); etq.append(iconoSvg(TIPOS_PUB[tipo][1]), TIPOS_PUB[tipo][0]);
    cab.append(av, q, etq); m.append(cab);
    if (p.apuesta) m.append(tarjetaApuesta(p.apuesta));
    if (p.foto) {
      const img = el("img");
      img.alt = "Foto de la publicación de " + (p.mio ? "ti" : p.autor);
      showPostImage(img, p.id, token, { lazy: true });
      img.onclick = async () => {
        try {
          const grande = $("visor-img");
          grande.src = await postImage(p.id, token);
          try { await grande.decode(); } catch (e) {}
          // la foto crece desde su lugar en el feed hasta el visor (View Transitions; sin soporte, se abre directo)
          img.style.viewTransitionName = "nx-foto";
          transition(() => { img.style.viewTransitionName = ""; grande.style.viewTransitionName = "nx-foto"; $("visor").hidden = false; });
        } catch { estado("No se pudo abrir la foto."); }
      };
      m.append(img);
    }
    if (p.texto) m.append(el("p", "", p.texto));
    if (p.link && /^https:\/\//.test(p.link)) {
      const a = el("a", "ir"); a.append(iconoSvg("enlace"), "Abrir enlace"); a.href = p.link; a.target = "_blank"; a.rel = "noopener noreferrer";
      const dom = dominio(p.link); if (dom) a.append(el("small", "ir-dominio", dom));
      m.append(a);
    }
    const reac = el("div", "reacciones");
    ["🔥", "👍", "😂"].forEach(e => {
      const n = (p.reacciones || {})[e] || 0, mia = (p.mias || []).includes(e);
      const bt = el("button", "", n ? `${e} ${n}` : e); bt.type = "button";
      bt.setAttribute("aria-pressed", String(mia)); bt.setAttribute("aria-label", `Reaccionar ${e}`);
      bt.onclick = async () => {
        bt.disabled = true;
        try { await api("reaccionar", { id: p.id, emoji: e }); firmaFeed = ""; await cargarFeed(); }
        catch (err) { estado(err.message || "No se pudo reaccionar."); bt.disabled = false; }
      };
      reac.append(bt);
    });
    m.append(reac);
    const pie = el("div", "pie"), vida = el("span", "vida"); vida.append(iconoSvg("reloj"), quedan(Date.parse(p.expira))); pie.append(vida);
    if (p.mio) {
      const bajar = el("button", "", "Bajar"); bajar.type = "button";
      bajar.onclick = async () => {
        if (bajar.dataset.ok !== "1") { bajar.dataset.ok = "1"; bajar.textContent = "¿Seguro? Toca otra vez"; return; }
        bajar.disabled = true;
        try { await api("bajar", { id: p.id }); cargarFeed(); } catch (e) { estado(e.message || "No se pudo bajar."); bajar.disabled = false; }
      };
      if (!(p.apuesta && p.apuesta.resultado)) pie.append(bajar);
    }
    m.append(pie); cont.append(m);
  });
  // V2: keep reading position stable when the feed refreshes.
}
$("visor").addEventListener("click", () => { $("visor").hidden = true; $("visor-img").style.viewTransitionName = ""; $("visor-img").removeAttribute("src"); });

// Comprime la foto en el celular antes de subirla (máx. 1080 px, JPEG) para que pese poco.
function comprimir(file) {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onerror = () => mal(new Error("No se pudo leer la foto."));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => mal(new Error("Ese archivo no es una imagen."));
      img.onload = () => {
        const esc = Math.min(1, 1080 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
        const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        let q = 0.75, data = c.toDataURL("image/jpeg", q);
        while (data.length > 550000 && q > 0.35) { q -= 0.1; data = c.toDataURL("image/jpeg", q); }
        data.length > 590000 ? mal(new Error("La foto es muy pesada. Prueba con una captura más pequeña.")) : ok(data);
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(file);
  });
}
$("p-foto").addEventListener("change", async () => {
  const f = $("p-foto").files[0]; if (!f) return;
  try {
    fotoData = await comprimir(f);
    $("p-mini-img").src = fotoData; $("p-mini-txt").textContent = Math.round(fotoData.length * 0.75 / 1024) + " KB";
    $("p-mini").hidden = false;
  } catch (e) { estado(e.message); fotoData = null; }
});
$("p-ver-link").addEventListener("click", () => {
  const abierto = $("pub").classList.toggle("con-link");
  $("p-ver-link").setAttribute("aria-expanded", String(abierto));
  if (abierto) $("p-link").focus();
});
$("p-quitar").addEventListener("click", () => { fotoData = null; $("p-foto").value = ""; $("p-mini").hidden = true; });
// Compositor: compacto mientras no se usa; se expande al escribir. El botón flotante lo abre como superficie completa.
const pubForm = $("pub");
const pubPermanente = $("nx-posts-form");
const pubFlotante = $("pub-flotante");
let hojaActiva = null;
const pubVacio = () => !$("p-texto").value.trim() && !$("p-link").value.trim() && !fotoData;
function compositorActivo() {
  if (guestAccount || document.documentElement.dataset.consultaV1 === "1") return pubPermanente.hidden ? null : pubPermanente;
  return pubForm;
}
function actualizarPublicarFlotante() {
  const form = compositorActivo();
  if (!form || hojaActiva || !form.getClientRects().length) { pubFlotante.hidden = true; return; }
  const r = form.getBoundingClientRect();
  pubFlotante.hidden = r.bottom >= 60;
  pubFlotante.setAttribute("aria-controls", form.id);
}
function abrirHoja() {
  const form = compositorActivo();
  if (!form || hojaActiva || !form.getClientRects().length) return;
  const r = pubFlotante.getBoundingClientRect();
  form.style.setProperty("--hoja-ox", `${r.left + r.width / 2}px`);
  form.style.setProperty("--hoja-oy", `${r.top + r.height / 2}px`);
  hojaActiva = form;
  form.classList.add("abierto", "hoja"); document.body.classList.add("pub-hoja");
  pubFlotante.setAttribute("aria-expanded", "true");
  form.querySelector("textarea").focus({ preventScroll:true });
}
function cerrarHoja(devolverFoco = true) {
  if (!hojaActiva) return;
  const activa = hojaActiva;
  hojaActiva = null;
  activa.classList.remove("hoja"); document.body.classList.remove("pub-hoja");
  if (activa === pubForm && pubVacio()) activa.classList.remove("abierto");
  pubFlotante.setAttribute("aria-expanded", "false");
  actualizarPublicarFlotante();
  if (devolverFoco && !pubFlotante.hidden) pubFlotante.focus({ preventScroll:true });
}
pubForm.addEventListener("focusin", () => pubForm.classList.add("abierto"));
pubForm.addEventListener("focusout", () => setTimeout(() => {
  if (!pubForm.contains(document.activeElement) && !pubForm.classList.contains("hoja") && pubVacio()) pubForm.classList.remove("abierto");
}, 120));
pubFlotante.addEventListener("click", abrirHoja);
["pub-cerrar","nx-posts-cerrar"].forEach(id => $(id).addEventListener("click", () => cerrarHoja()));
document.addEventListener("keydown", e => { if (e.key === "Escape" && hojaActiva) cerrarHoja(); });
document.addEventListener("pointerdown", e => { if (hojaActiva && !hojaActiva.contains(e.target) && !pubFlotante.contains(e.target)) cerrarHoja(); });
// el botón flotante aparece cuando el compositor ya no se ve
const observarCompositor = new IntersectionObserver(actualizarPublicarFlotante, { rootMargin:"-60px 0px 0px 0px" });
[pubForm,pubPermanente].forEach(form => observarCompositor.observe(form));
let revisarFlotante = 0;
window.addEventListener("scroll", () => {
  if (vista !== "comunidad" || revisarFlotante) return;
  revisarFlotante = requestAnimationFrame(() => {
    revisarFlotante = 0;
    actualizarPublicarFlotante();
  });
}, { passive:true });
new MutationObserver(() => {
  if (pubPermanente.hidden && hojaActiva === pubPermanente) cerrarHoja(false);
  actualizarPublicarFlotante();
}).observe(pubPermanente, { attributes:true, attributeFilter:["hidden"] });
$("pub").addEventListener("submit", async e => {
  e.preventDefault();
  const texto = $("p-texto").value.trim(), link = $("p-link").value.trim();
  if (!texto && !link && !fotoData) { estado("Escribe algo, agrega una foto o un link."); return; }
  if (link && !/^https:\/\/\S+$/.test(link)) { estado("El link debe empezar con https://"); return; }
  $("p-btn").disabled = true; estado("Publicando…");
  try {
    await api("publicar", { texto, link, imagen: fotoData, horas: Number($("p-horas").value) });
    $("p-texto").value = ""; $("p-link").value = ""; fotoData = null; $("p-foto").value = ""; $("p-mini").hidden = true;
    estado(""); cerrarHoja(); pubForm.classList.remove("abierto"); await cargarFeed(); window.scrollTo(0, document.body.scrollHeight);
  } catch (err) { estado(err.message || "No se pudo publicar."); }
  $("p-btn").disabled = false;
});
document.addEventListener("visibilitychange", () => { if (!document.hidden && vista === "comunidad" && listo) cargarFeed(); });

// ---------------------------------------------------------------- perfil y equipo favorito (tema)
let perfil = null;
const okUrl = u => /^https:\/\//.test(u || "") ? u : "";
const hexOk = c => /^#[0-9a-f]{6}$/i.test(c || "") ? c : null;
const oscuro = () => document.documentElement.dataset.theme === "dark" || (document.documentElement.dataset.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
function aplicarTema() {
  const e = perfil && perfil.equipo_fav, raiz = document.documentElement.style, b = document.body;
  ["--accent", "--accent-ink", "--win", "--h1", "--h2", "--h3", "--fav-logo"].forEach(v => raiz.removeProperty(v));
  b.classList.remove("con-equipo", "equipo-mucho");
  $("menu-fav").replaceChildren(iconoSvg("escudo"));
  if (!e) return;
  let c = hexOk(e.color) || "#1d7a52", c2 = hexOk(e.color2) || c;
  // Si el color principal casi no se ve (muy oscuro en modo oscuro o muy claro en modo claro), usar el secundario
  const ve = x => oscuro() ? luz(x) > .06 : luz(x) < .6;
  if (!ve(c) && ve(c2)) [c, c2] = [c2, c];
  const { accent, ink } = accessibleAccent(c, oscuro());
  raiz.setProperty("--accent", accent);
  raiz.setProperty("--accent-ink", ink);
  // La portada necesita un color oscuro para que se lea el texto blanco (p. ej. América: azul de fondo, amarillo de acento)
  const base = luz(c) <= .2 ? c : luz(c2) <= .2 ? c2 : mezclar(c, "#000000", .5);
  raiz.setProperty("--h1", mezclar(base, "#ffffff", .08)); raiz.setProperty("--h2", mezclar(base, "#000000", .3)); raiz.setProperty("--h3", mezclar(base, "#000000", .6));
  if (okUrl(e.logo)) { raiz.setProperty("--fav-logo", `url("${e.logo}")`); $("menu-fav").innerHTML = ""; $("menu-fav").append(imagen(e.logo)); }
  b.classList.add("con-equipo");
  if (e.intensidad === "mucho") b.classList.add("equipo-mucho");
  document.querySelector('meta[name="theme-color"]').content = e.intensidad === "mucho" ? mezclar(base, "#000000", .3) : (oscuro() ? "#0B1220" : "#F2F4F7");
}
async function cargarPerfil() {
  try {
    const generacion = sesionGeneracion;
    const revisionVisual = revisionExperiencia;
    const actual = await api("perfil");
    if (generacion !== sesionGeneracion) return;
    perfil = actual;
    permanentPosts.configure(Boolean(perfil?.social));
    $("nx-social-buscar-comunidad").hidden = !perfil?.social;
    $("nx-feed-historico-titulo").textContent = perfil?.social ? "Mis publicaciones de Bitácora" : "Publicaciones recientes";
    if (vista === "perfil" && perfil?.social) social.enter();
    if (vista === "comunidad" && perfil?.publicaciones_permanentes) permanentPosts.open();
    temaSincronizado = { ...TEMA_BASE, ...perfil?.tema };
    if (revisionVisual === revisionExperiencia && !guardadosExperiencia) {
      cargarExperienciaCuenta(perfil?.experiencia_visual);
      ajustarConPerfil(perfil?.tema);
    }
    if (perfil?.tema || Array.isArray(perfil?.capacidades_personales)) {
      tema = { ...temaSincronizado };
      try { localStorage.setItem("mi-tema", JSON.stringify(tema)); } catch (e) {}
      fondoRevisado = false; revisarFondoClub();
    }
    aplicarDiseno(); pintarEquipo();
    if (vista === "inicio") pintarInicio();
    // la portada del Perfil se pinta antes de que llegue el perfil: se repinta con nombre y equipo reales
    if (vista === "perfil") pintarPerfilPagina();
    return actual;
  } catch (e) {}
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", aplicarDiseno);

let intensidad = "poco";
function pintarEquipo() {
  const e = perfil && perfil.equipo_fav, cont = $("eq-actual");
  const personal = Array.isArray(perfil?.capacidades_personales);
  const editable = !personal || perfil.capacidades_personales.includes("fav");
  $("eq-form").hidden = $("eq-int").hidden = !editable;
  $("eq-aviso").textContent = personal
    ? (editable ? "Tu elección personaliza los colores y el escudo en Nexo." : "Puedes consultar tu equipo favorito durante la transición.")
    : "La página toma los colores y el escudo de tu equipo, y el bot te avisa por Telegram antes de sus partidos.";
  cont.innerHTML = "";
  if (e) {
    intensidad = e.intensidad || "poco";
    cont.append(okUrl(e.logo) ? imagen(e.logo) : el("span", "", "⭐"));
    const t = el("div"); t.append(el("b", "", e.nombre), el("small", "", e.liga || ""));
    const col = el("div", "colores");
    [e.color, e.color2].map(hexOk).filter(Boolean).forEach(x => { const i = el("i"); i.style.background = x; col.append(i); });
    t.append(col); cont.append(t);
  } else {
    cont.append(el("span", "", "⭐"));
    const t = el("div"); t.append(el("b", "", "Sin equipo"), el("small", "", "Búscalo abajo y tócalo")); cont.append(t);
  }
  $("eq-quitar").hidden = !e || !editable;
  document.querySelectorAll("[data-i]").forEach(x => x.setAttribute("aria-selected", String(x.dataset.i === intensidad)));
}
async function fijarEquipo(k) {
  estado("Guardando tu equipo…");
  try { const r = await api("fav", { k, intensidad }); perfil = { ...(perfil || {}), equipo_fav: r.equipo_fav }; aplicarTema(); pintarEquipo(); estado(""); $("eq-ops").innerHTML = ""; }
  catch (e) { estado(e.message || "No se pudo guardar."); }
}
$("eq-form").addEventListener("submit", async ev => {
  ev.preventDefault();
  const q = $("eq-q").value.trim(); if (!q) return;
  const cont = $("eq-ops"); cont.innerHTML = ""; cont.append(el("p", "hint", "Buscando…"));
  try {
    const ops = await api("sugerir", { texto: q }); cont.innerHTML = "";
    if (!ops.length) cont.append(el("p", "empty", "No encontré ese equipo. Prueba con otro nombre."));
    ops.forEach(o => {
      const bt = el("button"); bt.type = "button";
      if (okUrl(o.logo)) bt.append(imagen(o.logo));
      const t = el("span"); t.append(el("b", "", o.nombre), el("br"), el("small", "hint", o.liga)); bt.append(t);
      bt.onclick = () => fijarEquipo(o.k); cont.append(bt);
    });
  } catch (e) { cont.innerHTML = ""; estado(e.message || "No se pudo buscar."); }
});
document.querySelectorAll("[data-i]").forEach(b => b.addEventListener("click", () => {
  intensidad = b.dataset.i;
  document.querySelectorAll("[data-i]").forEach(x => x.setAttribute("aria-selected", String(x === b)));
  const e = perfil && perfil.equipo_fav;
  if (e && e.k) fijarEquipo(e.k);
}));
$("eq-quitar").addEventListener("click", async () => {
  try { await api("fav", { k: "" }); perfil = { ...(perfil || {}), equipo_fav: null }; aplicarTema(); pintarEquipo(); }
  catch (e) { estado(e.message || "No se pudo quitar."); }
});

// ---------------------------------------------------------------- movimiento de líneas
let lineasDatos = [], lineasFiltro = "mueven", lineasCargadas = 0;
const NOMBRE_MK = { h2h: "Ganador", totals: "Total", spreads: "Hándicap" };
const DEP = d => /nfl/.test(d) ? "🏈" : /nba/.test(d) ? "🏀" : /mlb/.test(d) ? "⚾" : "⚽";
async function cargarLineas() {
  if (Date.now() - lineasCargadas < 120000 && lineasDatos.length) return pintarLineas();
  try { lineasDatos = await api("lineas"); lineasCargadas = Date.now(); pintarLineas(); }
  catch (e) { $("lineas").innerHTML = ""; $("lineas").append(el("p", "empty", e.message || "No se pudieron cargar las líneas.")); }
}
function grafica(serie, color) {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 300 52"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true");
  const ys = serie.map(p => Number(p[1])), min = Math.min(...ys), max = Math.max(...ys), rango = Math.max(max - min, 0.02);
  const pts = ys.map((y, i) => [ys.length === 1 ? 150 : 6 + i * 288 / (ys.length - 1), 46 - ((y - min) / rango) * 38]);
  // área sombreada bajo la línea
  const id = "g" + Math.random().toString(36).slice(2, 8), defs = document.createElementNS(ns, "defs");
  defs.innerHTML = `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`;
  svg.append(defs);
  if (pts.length > 1) { const area = document.createElementNS(ns, "polygon");
    area.setAttribute("points", [...pts, [pts[pts.length - 1][0], 52], [pts[0][0], 52]].map(p => p.join(",")).join(" ")); area.setAttribute("fill", `url(#${id})`); svg.append(area); }
  const base = document.createElementNS(ns, "line");
  base.setAttribute("x1", 0); base.setAttribute("x2", 300); base.setAttribute("y1", pts[0][1]); base.setAttribute("y2", pts[0][1]);
  base.setAttribute("stroke", "currentColor"); base.setAttribute("stroke-opacity", ".18"); base.setAttribute("stroke-dasharray", "3 3");
  svg.append(base);
  const path = document.createElementNS(ns, "polyline");
  path.setAttribute("points", pts.map(p => p.join(",")).join(" ")); path.setAttribute("fill", "none");
  path.setAttribute("stroke", color); path.setAttribute("stroke-width", "2.5"); path.setAttribute("stroke-linejoin", "round"); path.setAttribute("stroke-linecap", "round"); path.setAttribute("vector-effect", "non-scaling-stroke");
  svg.append(path);
  pts.forEach((u, i) => { const c = document.createElementNS(ns, "ellipse");
    c.setAttribute("cx", u[0]); c.setAttribute("cy", u[1]); c.setAttribute("rx", i === pts.length - 1 ? 4.5 : 2.5); c.setAttribute("ry", i === pts.length - 1 ? 4 : 2.2); c.setAttribute("fill", color); svg.append(c); });
  return svg;
}
function pintarLineas() {
  const cont = $("lineas"); cont.innerHTML = "";
  const ahora = Date.now();
  let lista = lineasDatos.filter(l => Date.parse(l.inicio) > ahora - 3 * 3600000).map(l => {
    const s = l.serie || [], mov = s.length > 1 ? Number(s[s.length - 1][1]) - Number(s[0][1]) : 0;
    return { ...l, mov, n: s.length };
  });
  if (lineasFiltro === "mueven") lista = lista.filter(l => l.n > 1 && Math.abs(l.mov) >= 0.005).sort((a, b) => Math.abs(b.mov) - Math.abs(a.mov)).slice(0, 40);
  else lista.sort((a, b) => a.inicio.localeCompare(b.inicio) || a.partido.localeCompare(b.partido));
  if (!lista.length) {
    cont.append(el("p", "empty", lineasFiltro === "mueven"
      ? "Todavía no hay movimientos: se necesitan al menos 2 escaneos del mismo partido (el bot escanea 7:00 y 18:00)."
      : "No hay líneas guardadas de partidos próximos."));
    return;
  }
  lista.forEach(l => {
    const pts = l.mov * 100, cls = pts >= 0.5 ? "sube" : pts <= -0.5 ? "baja" : "igual";
    const c = el("div", "linea" + (Math.abs(pts) >= 3 ? " fuerte" + (pts < 0 ? " fbaja" : "") : ""));
    const top = el("div", "lin-top"), t = el("div");
    t.append(el("div", "sel", l.seleccion),
      el("div", "meta", `${DEP(l.deporte)} ${l.partido} · ${NOMBRE_MK[l.mercado] || l.mercado} · ${new Date(l.inicio).toLocaleString("es-MX", { weekday: "short", hour: "2-digit", minute: "2-digit" })}`));
    const m = el("div", "lin-mov " + cls, l.n > 1 ? `${pts > 0 ? "▲ +" : pts < 0 ? "▼ " : ""}${pts.toFixed(1)} pts` : "—");
    top.append(t, m);
    const color = getComputedStyle(document.documentElement).getPropertyValue(cls === "sube" ? "--win" : cls === "baja" ? "--loss" : "--muted").trim();
    const g = el("div", "lin-graf"); g.append(grafica(l.serie || [[0, 0]], color)); g.style.color = "var(--fg)";
    const s0 = l.serie || [], ini = s0.length ? Number(s0[0][1]) * 100 : null, fin = s0.length ? Number(s0[s0.length - 1][1]) * 100 : null;
    const pie = el("div", "lin-pie");
    pie.innerHTML = `<span>Empezó en <b>${ini == null ? "—" : ini.toFixed(1) + "%"}</b></span><span>${l.n} escaneo${l.n === 1 ? "" : "s"}</span><span>Ahora <b>${fin == null ? "—" : fin.toFixed(1) + "%"}</b></span>`;
    c.append(top, g, pie); cont.append(c);
  });
}
document.querySelectorAll("[data-l]").forEach(b => b.addEventListener("click", () => {
  lineasFiltro = b.dataset.l;
  document.querySelectorAll("[data-l]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  pintarLineas();
}));

// ---------------------------------------------------------------- quiniela
let quiniela = null;
const cuando = t => new Date(t).toLocaleString("es-MX", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
async function cargarQuiniela() {
  try { quiniela = await api("quiniela"); pintarQuiniela(); }
  catch (e) { $("q-partidos").innerHTML = ""; $("q-partidos").append(el("p", "empty", e.message || "No se pudo cargar la quiniela.")); }
}
function pintarQuiniela() {
  const q = quiniela, cont = $("q-partidos"); cont.innerHTML = "";
  const mios = {}; (q.picks || []).filter(p => p.mio).forEach(p => mios[p.evento] = p.pick);
  const partidos = q.partidos || [];
  $("q-liga").textContent = partidos[0] ? `${partidos[0].liga} · próximos ${partidos.length}` : "Sin jornada";
  $("q-mis").textContent = `${partidos.filter(p => mios[`${p.ruta}:${p.id}`]).length} / ${partidos.length}`;
  const yo = (q.tabla || []).find(t => t.yo); $("q-pts").textContent = yo ? `${yo.puntos} de ${yo.jugados}` : "0";
  if (!partidos.length) cont.append(el("p", "empty", "No hay partidos de la jornada en los próximos días."));
  partidos.forEach(p => {
    const ev = `${p.ruta}:${p.id}`, c = el("div", "q-partido");
    c.append(el("div", "cuando", `${p.liga} · ${cuando(p.inicio)}`));
    const fila = el("div", "q-picks");
    const boton = (pick, equipo) => {
      const b = el("button"); b.type = "button"; b.setAttribute("aria-pressed", String(mios[ev] === pick));
      if (equipo) { if (okUrl(equipo.logo)) b.append(imagen(equipo.logo)); b.append(el("span", "", equipo.nombre)); }
      else { b.className = "emp"; b.textContent = "Empate"; }
      b.onclick = async () => {
        fila.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
        try { await api("quiniela_pick", { ruta: p.ruta, evento: p.id, pick }); mios[ev] = pick;
          quiniela.picks = (quiniela.picks || []).filter(x => !(x.mio && x.evento === ev)).concat([{ mio: true, evento: ev, pick }]);
          $("q-mis").textContent = `${partidos.filter(x => mios[`${x.ruta}:${x.id}`]).length} / ${partidos.length}`;
          if (navigator.vibrate) navigator.vibrate(12);
        } catch (e) { estado(e.message || "No se pudo guardar tu pick."); cargarQuiniela(); }
      };
      return b;
    };
    fila.append(boton("L", p.local), boton("E"), boton("V", p.visita));
    c.append(fila);
    const otros = (q.picks || []).filter(x => !x.mio && x.evento === ev);
    if (otros.length) { const o = el("div", "q-otros"); otros.forEach(x => o.append(el("span", "", `${x.nombre}: ${x.pick ? { L: "local", E: "empate", V: "visita" }[x.pick] : "🔒"}`))); c.append(o); }
    cont.append(c);
  });
  // tabla
  const tab = $("q-tabla"); tab.innerHTML = "";
  if (!(q.tabla || []).length) tab.append(el("p", "empty", "Aún nadie juega. ¡Sé el primero!"));
  (q.tabla || []).forEach((t, i) => {
    const d = el("div", t.yo ? "yo" : ""); d.append(el("span", "", ["🥇", "🥈", "🥉"][i] || `${i + 1}.`),
      el("span", "", (t.yo ? "Tú" : t.nombre) + ` · ${t.jugados} jugados`), el("span", "pts", String(t.puntos))); tab.append(d);
  });
  // ya jugados (mis picks con resultado)
  const pas = $("q-pasados"); pas.innerHTML = "";
  const res = q.res || {};
  const jugados = (q.picks || []).filter(x => x.mio && res[x.evento] && x.partido);
  $("q-pas-tit").hidden = !jugados.length;
  jugados.sort((a, b) => String(b.inicio).localeCompare(String(a.inicio))).forEach(x => {
    const ok = res[x.evento].res === x.pick, d = el("div", "res " + (ok ? "gana" : "pierde"));
    const t = el("div"); t.append(el("div", "sel", x.partido), el("div", "meta", `Tu pick: ${{ L: "local", E: "empate", V: "visita" }[x.pick]} · ${res[x.evento].marcador || ""}`));
    d.append(t, el("div", "amt num", ok ? "✓ +1" : "✗"));
    pas.append(d);
  });
}

// ---------------------------------------------------------------- retos 1 vs 1
let retosDatos = null, retoLado = null;
async function cargarRetos() {
  if (!perfil) await cargarPerfil();
  try { retosDatos = await api("retos"); pintarRetos(); }
  catch (e) { $("rt-lista").innerHTML = ""; $("rt-lista").append(el("p", "empty", e.message || "No se pudieron cargar los retos.")); }
}
function partidoSel() { return (retosDatos.partidos || []).find(p => `${p.ruta}|${p.id}` === $("rt-partido").value); }
function pintarLados() {
  const p = partidoSel(), cont = $("rt-lado"); cont.innerHTML = ""; retoLado = null;
  if (!p) return;
  [["visita", p.visita], ["local", p.local]].forEach(([lado, t]) => {
    const b = el("button"); b.type = "button"; b.setAttribute("aria-pressed", "false");
    if (okUrl(t.logo)) b.append(imagen(t.logo)); b.append(el("span", "", "Voy con " + t.nombre));
    b.onclick = () => { retoLado = lado; cont.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); };
    cont.append(b);
  });
}
$("rt-partido").addEventListener("change", pintarLados);
function pintarRetos() {
  const d = retosDatos, yo = String(chatPropio());
  const rv = $("rt-rival"), pv = rv.value; rv.innerHTML = "";
  (d.amigos || []).forEach(a => { const o = el("option", "", a.nombre); o.value = a.chat_id; rv.append(o); });
  if (!(d.amigos || []).length) { const o = el("option", "", "No hay amigos con acceso todavía"); o.value = ""; rv.append(o); }
  if (pv) rv.value = pv;
  const ps = $("rt-partido"), pp = ps.value; ps.innerHTML = "";
  let liga = null, grupo = null;
  (d.partidos || []).forEach(p => {
    if (p.liga !== liga) { liga = p.liga; grupo = el("optgroup"); grupo.label = p.liga; ps.append(grupo); }
    const o = el("option", "", `${p.visita.nombre} vs ${p.local.nombre} · ${cuando(p.inicio)}`); o.value = `${p.ruta}|${p.id}`; grupo.append(o);
  });
  if (pp) ps.value = pp;
  pintarLados();
  // marcador
  const term = (d.retos || []).filter(r => r.estado === "terminado");
  $("rt-g").textContent = term.filter(r => r.ganador === yo).length;
  $("rt-e").textContent = term.filter(r => r.ganador === "empate").length;
  $("rt-p").textContent = term.filter(r => r.ganador && r.ganador !== yo && r.ganador !== "empate").length;
  const cont = $("rt-lista"); cont.innerHTML = "";
  const pend = (d.retos || []).filter(r => r.estado === "pendiente" && r.rival === yo).length;
  $("retos-punto").hidden = !pend; $("retos-punto").textContent = pend;
  if (!(d.retos || []).length) { cont.append(el("p", "empty", "Aún no tienes retos. ¡Reta a alguien!")); return; }
  (d.retos || []).forEach(r => {
    const soyRetador = r.retador === yo, miLado = soyRetador ? r.lado : (r.lado === "local" ? "visita" : "local");
    const otro = soyRetador ? r.rival_nombre : r.retador_nombre;
    const c = el("div", "reto" + (r.estado === "terminado" ? (r.ganador === yo ? " gane" : r.ganador === "empate" ? "" : " perdi") : ""));
    const est = { pendiente: soyRetador ? "⏳ Esperando que acepte" : "🔔 Falta que respondas", aceptado: "🔥 Aceptado · en juego", rechazado: "🙅 Rechazado",
      terminado: r.ganador === yo ? "🏆 Ganaste" : r.ganador === "empate" ? "🤝 Empate" : "😬 Perdiste", cancelado: "Cancelado" }[r.estado] || r.estado;
    c.append(el("div", "quien-r", `${soyRetador ? "Tú retaste a" : "Te retó"} ${otro || "un amigo"} · ${est}`));
    const vs = el("div", "vs");
    const lado = (k, nombre, logo) => { const x = el("div", "lado" + (k === miLado ? " mio" : "")); if (okUrl(logo)) x.append(imagen(logo)); x.append(el("span", "", nombre + (k === miLado ? " (tú)" : ""))); return x; };
    vs.append(lado("visita", r.visita, r.logo_visita), el("span", "x", r.marcador ? "" : "VS"), lado("local", r.local, r.logo_local));
    c.append(vs);
    c.append(el("div", "meta", r.marcador ? `🏁 ${r.marcador}` : `🕒 ${cuando(r.inicio)}`));
    if (r.premio) c.append(el("div", "meta", `🎁 El que pierda: ${r.premio}`));
    const acc = el("div", "actions");
    if (r.estado === "pendiente" && !soyRetador) {
      const si = el("button", "primary", "✅ Acepto"), no = el("button", "", "🙅 Paso"); si.type = no.type = "button";
      si.onclick = () => responderReto(r.id, true); no.onclick = () => responderReto(r.id, false); acc.append(si, no);
    }
    if (r.estado === "pendiente" && soyRetador) {
      const x = el("button", "", "Cancelar reto"); x.type = "button";
      x.onclick = async () => { try { await api("reto_cancelar", { id: r.id }); cargarRetos(); } catch (e) { estado(e.message); } };
      acc.append(x);
    }
    if (acc.childElementCount) c.append(acc);
    cont.append(c);
  });
}
async function responderReto(id, acepta) {
  try { await api("reto_responder", { id, acepta }); if (navigator.vibrate) navigator.vibrate(20); cargarRetos(); }
  catch (e) { estado(e.message || "No se pudo responder."); }
}
$("rt-form").addEventListener("submit", async ev => {
  ev.preventDefault();
  const p = partidoSel();
  if (!$("rt-rival").value) { estado("Elige a quién retas."); return; }
  if (!p) { estado("Elige un partido."); return; }
  if (!retoLado) { estado("Toca el equipo con el que vas."); return; }
  $("rt-btn").disabled = true; estado("Mandando reto…");
  try {
    await api("reto_crear", { rival: $("rt-rival").value, ruta: p.ruta, evento: p.id, lado: retoLado, premio: $("rt-premio").value.trim() });
    $("rt-premio").value = ""; estado("✅ Reto enviado: le llegó a tu amigo por Telegram."); setTimeout(() => estado(""), 3500);
    cargarRetos();
  } catch (e) { estado(e.message || "No se pudo mandar el reto."); }
  $("rt-btn").disabled = false;
});
function chatPropio() { return perfil && perfil.chat_id ? perfil.chat_id : (retosDatos && retosDatos.yo) || ""; }

// ---------------------------------------------------------------- modo práctica
let practica = null, boleto = new Map();      // evento -> opción
const fmt0 = n => (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("es-MX", { maximumFractionDigits: 2 });
let prModo = "libre", torneoDatos = null;
async function cargarPractica() {
  if (prModo === "torneo") return cargarTorneo();
  try { practica = await api("practica"); pintarPractica(); }
  catch (e) { $("pr-opciones").innerHTML = ""; $("pr-opciones").append(el("p", "empty", e.message || "No se pudo cargar.")); }
}
function pintarPractica() {
  const T = prModo === "torneo" ? torneoDatos : null;
  const p = T ? { ...practica, apuestas: T.mias, opciones: (practica.opciones || []).filter(o => Date.parse(o.inicio) < Date.parse(T.termina)) } : practica;
  const pf = p.perfil || {};
  const banca = T ? Number(T.banca) : Number(pf.practica_banca) || 0, juego = T ? Number(T.en_juego) : Number(pf.practica_en_juego) || 0;
  $("tor-panel").hidden = !T; $("pr-reset").hidden = !!T;
  $("pr-saludo").textContent = T ? "🏆 Torneo semanal · todos empiezan con $1,000" : "🎮 Modo práctica · dinero de mentira";
  $("pr-mis-tit").textContent = T ? "Mis apuestas del torneo" : "Mis apuestas de práctica";
  $("pr-banca-lbl").textContent = T ? "Banca del torneo (disponible)" : "Banca de práctica";
  if (!$("pr-verdict").dataset.orig) $("pr-verdict").dataset.orig = $("pr-verdict").textContent;
  $("pr-verdict").textContent = T ? "Misma mecánica que la práctica, pero contra todos: cada lunes la banca vuelve a $1,000 y gana quien termine el domingo con más dinero." : $("pr-verdict").dataset.orig;
  $("pr-banca").textContent = fmt0(banca - juego); $("pr-juego").textContent = fmt0(juego);
  const cerr = (p.apuestas || []).filter(a => a.estado !== "pendiente");
  const gan = banca - 1000; $("pr-gan").textContent = (gan > 0 ? "+" : "") + fmt0(gan); $("pr-gan").className = clase(gan);
  $("pr-rec").textContent = `${cerr.filter(a => a.estado === "gana").length}–${cerr.filter(a => a.estado === "pierde").length}`;
  $("pr-par").textContent = (p.apuestas || []).filter(a => a.tipo === "parlay").length;
  $("pr-sim").textContent = (p.apuestas || []).filter(a => a.tipo === "simple").length;
  // opciones agrupadas por partido
  const cont = $("pr-opciones"); cont.innerHTML = "";
  const grupos = new Map();
  (p.opciones || []).forEach(o => { if (!grupos.has(o.evento)) grupos.set(o.evento, []); grupos.get(o.evento).push(o); });
  if (!grupos.size) cont.append(el("p", "empty", "No hay partidos próximos del bot. Las opciones salen después de cada escaneo (7:00 y 18:00)."));
  [...grupos.values()].sort((a, b) => a[0].inicio.localeCompare(b[0].inicio)).forEach(ops => {
    const g = el("div", "opc-partido"), t = el("div", "t");
    t.append(el("b", "", `${DEP(ops[0].deporte)} ${ops[0].partido}`), el("span", "", cuando(ops[0].inicio)));
    const chips = el("div", "chips");
    ops.sort((a, b) => (a.mercado + a.seleccion).localeCompare(b.mercado + b.seleccion)).forEach(o => {
      const b = el("button", "chip-op"); b.type = "button";
      b.setAttribute("aria-pressed", String(boleto.get(o.evento)?.id === o.id));
      const pr = o.serie && o.serie.length ? Number(o.serie[o.serie.length - 1][1]) : null;
      b.append(el("span", "", o.seleccion), el("small", "", `${aAmericano(Number(o.minima))}${pr ? " · " + Math.round(pr * 100) + "%" : ""}`));
      b.onclick = () => {
        if (boleto.get(o.evento)?.id === o.id) boleto.delete(o.evento); else boleto.set(o.evento, o);
        chips.querySelectorAll(".chip-op").forEach(x => x.setAttribute("aria-pressed", "false"));
        if (boleto.get(o.evento)?.id === o.id) b.setAttribute("aria-pressed", "true");
        if (navigator.vibrate) navigator.vibrate(8);
        pintarBoleto();
      };
      chips.append(b);
    });
    g.append(t, chips); cont.append(g);
  });
  // mis apuestas de práctica
  const lista = $("pr-lista"); lista.innerHTML = "";
  if (!(p.apuestas || []).length) lista.append(el("p", "empty", "Todavía no haces apuestas de práctica."));
  (p.apuestas || []).forEach(a => {
    const c = el("div", "prac " + a.estado), g = Number(a.ganancia) || 0;
    const cab = el("div", "bank");
    cab.append(el("b", "", `${a.tipo === "parlay" ? `🎟 Parlay de ${(a.piernas || []).length}` : "🎯 Simple"} · ${fmt0(Number(a.monto))} a ${aAmericano(Number(a.cuota))}`),
      el("span", a.estado === "pendiente" ? "num" : clase(g),
        a.estado === "pendiente" ? `paga ${fmt0(Number(a.monto) * Number(a.cuota))}` : (g > 0 ? "+" : "") + fmt0(g)));
    c.append(cab);
    (a.piernas || []).forEach(x => {
      const pi = el("div", "pierna");
      pi.append(el("span", "", `${{ gana: "✅", pierde: "❌", nula: "➖" }[x.resultado] || "⏳"} ${x.seleccion} · ${x.partido}`),
        el("span", "num", aAmericano(Number(x.cuota))));
      c.append(pi);
    });
    lista.append(c);
  });
  pintarBoleto();
}
function pintarBoleto() {
  const sel = [...boleto.values()], bo = $("boleto");
  bo.hidden = !sel.length;
  if (!sel.length) return;
  const cuota = sel.reduce((x, o) => x * Number(o.minima), 1);
  $("bo-tit").textContent = sel.length > 1 ? `🎟 Parlay de ${sel.length}` : "🎯 Apuesta simple";
  const s = $("bo-sels"); s.innerHTML = ""; sel.forEach(o => s.append(el("span", "", `${o.seleccion} ${aAmericano(Number(o.minima))}`)));
  $("bo-cuota").textContent = momioDoble(cuota);
  const m = Number($("bo-monto").value) || 0;
  $("bo-premio").textContent = fmt0(m * cuota);
}
$("bo-monto").addEventListener("input", pintarBoleto);
$("bo-limpiar").addEventListener("click", () => { boleto.clear(); pintarPractica(); });
$("bo-btn").addEventListener("click", async () => {
  const m = Number($("bo-monto").value);
  if (!(m > 0)) { estado("Pon un monto."); return; }
  $("bo-btn").disabled = true;
  try {
    await api(prModo === "torneo" ? "torneo_crear" : "practica_crear", { senales: [...boleto.values()].map(o => o.id), monto: m });
    boleto.clear(); estado(prModo === "torneo" ? "🏆 ¡Jugada del torneo hecha! Revisa la tabla en vivo." : "🎮 ¡Apuesta de práctica hecha! Te aviso por Telegram cuando se cierre."); setTimeout(() => estado(""), 3500);
    if (navigator.vibrate) navigator.vibrate([10, 40, 10]);
    await cargarPractica();
  } catch (e) { estado(e.message || "No se pudo apostar."); }
  $("bo-btn").disabled = false;
});
$("pr-reset").addEventListener("click", async () => {
  const b = $("pr-reset");
  if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "¿Seguro? Se borra tu historial de práctica. Toca otra vez"; return; }
  b.dataset.ok = ""; b.textContent = "🔄 Empezar de cero ($1,000)";
  try { await api("practica_reiniciar"); boleto.clear(); cargarPractica(); } catch (e) { estado(e.message); }
});


// ---------------------------------------------------------------- señales del bot (lo que mandó por Telegram)
let senalesCargadas = 0, senalesDatos = [];
async function cargarSenales() {
  if (Date.now() - senalesCargadas < 120000) return pintarSenales();
  try { senalesDatos = await api("senales"); senalesCargadas = Date.now(); pintarSenales(); }
  catch (e) { $("senales").innerHTML = ""; $("senales").append(el("p", "empty", e.message || "No se pudieron cargar las señales.")); }
}
function bancaBotActual() {
  return bancaInicial + apuestas.filter(b => b.cartera === "bot").reduce((s, b) => s + ganancia(b), 0);
}
function montoSug(p, c) {
  if (!(p * c - 1 > 0)) return 0;
  return Math.max(Math.round(Math.min((p * c - 1) / (c - 1) * 0.25, 0.025) * bancaBotActual()), 5);
}
let senFiltro = "todas", senTodas = false;
const SEN_FILTROS = [["todas", "Todas"], ["hoy", "Hoy"], ["manana", "Mañana"], ["futbol", "⚽ Futbol"], ["nfl", "🏈 NFL"], ["nba", "🏀 NBA"], ["mlb", "⚾ MLB"]];
function pasaFiltroSen(p) {
  const d = new Date(p.inicio), hoy = new Date(), man = new Date(Date.now() + 864e5);
  const mismo = (a, b) => a.toDateString() === b.toDateString();
  if (senFiltro === "hoy") return mismo(d, hoy);
  if (senFiltro === "manana") return mismo(d, man);
  if (senFiltro === "futbol") return /^soccer/.test(p.deporte);
  if (["nfl", "nba", "mlb"].includes(senFiltro)) return new RegExp(senFiltro).test(p.deporte);
  return true;
}
function pintarSenales() {
  const cont = $("senales"); cont.innerHTML = "";
  const vigentes = senalesDatos.filter(p => Date.parse(p.inicio) > Date.now());
  $("sen-cuando").textContent = vigentes.length ? `${vigentes.length} partido(s)` : "";
  const bar = $("sen-filtro"); bar.innerHTML = "";
  bar.hidden = vigentes.length < 3;
  SEN_FILTROS.forEach(([k, t]) => {
    const n = k === "top" ? null : vigentes.filter(p => { const f0 = senFiltro; senFiltro = k; const r = pasaFiltroSen(p); senFiltro = f0; return r; }).length;
    if (n === 0 && k !== senFiltro) return;
    const b = el("button", "", n == null || k === "todas" ? t : `${t} · ${n}`); b.type = "button";
    b.setAttribute("aria-pressed", k === senFiltro);
    b.onclick = () => { senFiltro = k; senTodas = false; pintarSenales(); };
    bar.append(b);
  });
  const filtradas = vigentes.filter(pasaFiltroSen);
  const MAX = 3, lista = senTodas ? filtradas : filtradas.slice(0, MAX);
  const mas = $("sen-mas");
  mas.hidden = filtradas.length <= MAX;
  mas.textContent = senTodas ? "▲ Mostrar menos" : `▼ Ver todas las señales (${filtradas.length})`;
  mas.onclick = () => { senTodas = !senTodas; pintarSenales(); if (!senTodas) $("sen-sec").scrollIntoView({ behavior: "smooth" }); };
  if (!vigentes.length) { cont.append(el("p", "empty", "No hay señales vigentes. El bot escanea a las 7:00 y a las 18:00 si hay partidos de tu calendario.")); return; }
  if (!filtradas.length) { cont.append(el("p", "empty", "Ninguna señal con ese filtro.")); return; }
  lista.forEach(p => {
    const c = el("div", "senal"), cab = el("div", "cab");
    cab.append(el("b", "", `${DEP(p.deporte)} ${p.partido}`), el("span", "", cuando(p.inicio)));
    c.append(cab);
    ["h2h", "totals", "spreads"].forEach(mk => {
      const filas = (p.mercados[mk] || []).slice().sort((a, b) => b.prob - a.prob);
      if (!filas.length) return;
      c.append(el("div", "mk", NOMBRE_MK[mk]));
      const caja = el("div", "list"); caja.style.gap = "4px";
      filas.forEach((f, i) => {
        const fila = el("div", "op-sen" + (i === 0 && filas.length > 1 ? " top" : ""));
        if (i > 0) fila.hidden = true;            // por defecto solo la ⭐ (la más probable); las demás con "Ver …"
        const t = el("div");
        const monto = montoSug(f.prob, f.minima);
        t.append(el("div", "s", `${i === 0 && filas.length > 1 ? "⭐ " : ""}${f.seleccion} · ${(f.prob * 100).toFixed(1)}%${Math.abs(f.mov) >= .02 ? " ⚡" : ""}`));
        const sm = el("small"); sm.append("paga ", el("b", "paga", aAmericano(f.minima)), ` o mejor → $${monto}`); t.append(sm);
        const hayPA = f.minima_pa && aAmericano(f.minima_pa) !== aAmericano(f.minima);
        if (hayPA) { const pa = el("small", "sen-pa"); pa.append("⏩ con pago anticipado: ", el("b", "", aAmericano(f.minima_pa))); t.append(pa); }
        if (f.poly) { const dq = f.poly - f.prob, pq = el("small", "sen-pa");
          pq.append("🟣 Polymarket: ", el("b", "", Math.round(f.poly * 100) + "%"), Math.abs(dq) < .03 ? " ✅ coincide" : ` ⚠️ ${Math.round(Math.abs(dq) * 100)} pts ${dq > 0 ? "más" : "menos"}`); t.append(pq); }
        const fb = el("button", "sen-ficha-btn", "🧮 ¿Por qué?"); fb.type = "button";
        const fi = el("div", "sen-ficha"); fi.hidden = true;
        const justo = 1 / f.prob, ganMin = 5 * (f.prob * f.minima - 1);
        fi.innerHTML = `<span>📊 Probabilidad real (Pinnacle sin margen): <b>${(f.prob * 100).toFixed(1)}%</b></span>
          <span>⚖️ Momio justo: <b>${aAmericano(justo)}</b> · el bot pide <b>${aAmericano(f.minima)}</b> o más para que haya ventaja</span>
          <span>💲 A ${aAmericano(f.minima)}: en promedio ganas <b>${fmt(ganMin)}</b> por cada $5… y aun así pierdes <b>${Math.round((1 - f.prob) * 100)} de cada 100</b> veces.</span>
          <span>🚫 Si tu casa paga menos de ${aAmericano(f.minima)}, <b>no conviene</b> aunque sea el favorito.</span>${f.poly ? `
          <span>🟣 Polymarket (mercado de predicción, otra fuente independiente) le da <b>${(f.poly * 100).toFixed(0)}%</b>. ${Math.abs(f.poly - f.prob) < .03 ? "Coincide con Pinnacle: la probabilidad es más confiable." : "No coincide con Pinnacle: hay más duda de lo normal; mejor ir con cuidado."}</span>` : ""}${hayPA ? `
          <span>⏩ Con <b>pago anticipado</b> (te pagan si tu equipo llega a ir arriba por la ventaja de la casa) cobras un poco más seguido, así que basta con <b>${aAmericano(f.minima_pa)}</b>.</span>` : ""}`;
        fb.onclick = (ev) => { ev.stopPropagation(); fi.hidden = !fi.hidden; fb.textContent = fi.hidden ? "🧮 ¿Por qué?" : "▲ Ocultar"; };
        t.append(fb, fi);
        const bt = el("button", "", "Lo aposté"); bt.type = "button";
        bt.onclick = () => {
          $("f-partido").value = p.partido; $("f-sel").value = f.seleccion; $("f-prob").value = (f.prob * 100).toFixed(1);
          $("f-monto").value = monto; $("f-cuota").value = ""; vistaPrevia && vistaPrevia();
          $("f").scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => $("f-cuota").focus(), 400);
          estado("👉 Escribe el momio que te dieron y guarda."); setTimeout(() => estado(""), 4000);
        };
        fila.append(t, bt); caja.append(fila);
      });
      c.append(caja);
      if (filas.length > 1) {
        const mas = el("button", "mas-ops", filas.length === 2 ? "Ver la otra opción" : `Ver las otras ${filas.length - 1}`); mas.type = "button";
        mas.onclick = () => { caja.querySelectorAll(".op-sen").forEach(x => x.hidden = false); mas.remove(); };
        c.append(mas);
      }
    });
    cont.append(c);
  });
}

// ---------------------------------------------------------------- ¿Conviene? (momios de las casas, votos y análisis)
let conv = null, convFiltro = "todas", convSub = "senales", convTimer = null;
const CASAS_CV = ["Caliente", "Draftea"];
const clave3 = (p, mk, sel) => `${p}|${mk}|${sel}`;
function veredicto(prob, cuota) {
  if (!(cuota > 1)) return ["", ""];
  const v = prob * cuota - 1;
  return v >= .03 ? ["ok", `🟢 Barata · métele (+${(v * 100).toFixed(1)}%)`] : v >= 0 ? ["justo", `🟡 Precio justo · mejor no`] : ["mal", `🔴 Cara · no la metas (${(v * 100).toFixed(1)}%)`];
}
async function cargarConviene() {
  clearTimeout(convTimer);
  if (convSub === "analisis") return cargarAnalisis();
  try { conv = await api("conviene"); pintarConviene(); }
  catch (e) { if (!conv) { $("cv-lista").innerHTML = ""; $("cv-lista").append(el("p", "empty", e.message || "No se pudo cargar.")); } }
  if (vista === "conviene" && !document.hidden) convTimer = setTimeout(cargarConviene, 60000);
}
function datosConv() {
  const cot = {}, votos = {};
  (conv.cotizaciones || []).forEach(c => (cot[clave3(c.evento, c.mercado, c.seleccion)] ||= []).push(c));
  (conv.votos || []).forEach(v => (votos[clave3(v.evento, v.mercado, v.seleccion)] ||= []).push(v));
  return { cot, votos };
}
function llenarApuesta(partido, sel, prob, cuota, casa) {
  irA("bot");
  $("f-partido").value = partido; $("f-sel").value = sel; $("f-prob").value = (prob * 100).toFixed(1);
  $("f-cuota").value = cuota > 1 ? aAmericano(cuota) : ""; $("f-monto").value = montoSug(prob, cuota > 1 ? cuota : 0) || "";
  if (casa) $("f-casa").value = casa;
  setTimeout(() => { $("f").scrollIntoView({ behavior: "smooth", block: "center" }); (cuota > 1 ? $("f-monto") : $("f-cuota")).focus(); }, 250);
  vistaPrevia();
  estado(cuota > 1 ? "👉 Revisa el monto y guarda." : "👉 Escribe el momio que te dieron y guarda."); setTimeout(() => estado(""), 4000);
}
function pintarConviene() {
  const { cot, votos } = datosConv(), cont = $("cv-lista");
  const abiertos = new Set([...cont.querySelectorAll("details[open]")].map(d => d.dataset.ev));
  const enfocado = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.k;
  if (enfocado) return;                                   // no redibujar mientras escribes
  cont.innerHTML = "";
  const partidos = (conv.partidos || []).filter(p => Date.parse(p.inicio) > Date.now());
  let conValorTotal = 0;
  const lista = partidos.map(p => {
    const ops = [];
    ["h2h", "totals", "spreads"].forEach(mk => (p.mercados[mk] || []).slice().sort((a, b) => b.prob - a.prob).forEach((o, i) => ops.push({ ...o, mk, i })));
    const valor = ops.filter(o => (cot[clave3(p.evento, o.mk, o.seleccion)] || []).some(c => o.prob * c.cuota - 1 >= .03)).length;
    const nv = ops.reduce((s, o) => s + (votos[clave3(p.evento, o.mk, o.seleccion)] || []).length, 0);
    conValorTotal += valor;
    return { p, ops, valor, nv };
  }).filter(x => convFiltro === "todas" || (convFiltro === "valor" ? x.valor : x.nv));
  $("conv-punto").hidden = !conValorTotal; $("conv-punto").textContent = conValorTotal;
  if (!lista.length) {
    cont.append(el("p", "empty", convFiltro === "todas" ? "No hay señales vigentes. El bot escanea a las 7:00 y a las 18:00."
      : convFiltro === "valor" ? "Nadie ha encontrado momios con valor todavía. Captura lo que paga tu casa." : "Nadie ha votado todavía."));
    return;
  }
  lista.forEach(({ p, ops, valor, nv }, idx) => {
    const d = el("details", "cv-partido"); d.dataset.ev = p.evento;
    d.open = abiertos.size ? abiertos.has(p.evento) : idx < 2 || valor > 0;
    const sm = el("summary"), t = el("div");
    t.append(el("b", "", `${DEP(p.deporte)} ${p.partido}`), el("small", "", cuando(p.inicio)));
    const ch = el("div", "cv-chips");
    if (valor) ch.append(el("span", "v", `✅ ${valor}`));
    if (nv) ch.append(el("span", "", `🗳 ${nv}`));
    ch.append(el("span", "", `${ops.length} opc.`));
    sm.append(t, ch); d.append(sm);
    const cuerpo = el("div", "cv-cuerpo");
    let mkPrevio = null;
    ops.forEach(o => {
      if (o.mk !== mkPrevio) { mkPrevio = o.mk; cuerpo.append(el("div", "mk", NOMBRE_MK[o.mk])); }
      const k = clave3(p.evento, o.mk, o.seleccion), cs = cot[k] || [], vs = votos[k] || [];
      const box = el("div", "cv-op" + (cs.some(c => o.prob * c.cuota - 1 >= .03) ? " valor" : ""));
      const top = el("div", "t");
      top.append(el("b", "", `${o.i === 0 ? "⭐ " : ""}${o.seleccion}`), el("span", "", `${(o.prob * 100).toFixed(1)}% · mín ${aAmericano(o.minima)}`));
      box.append(top);
      // momios que capturo yo
      const casas = el("div", "cv-casas");
      CASAS_CV.forEach(casa => {
        const mia = cs.find(c => c.mio && c.casa === casa);
        const w = el("div", "cv-casa"), lab = el("label", "", casa), inp = el("input"), ver = el("span", "veredicto");
        inp.inputMode = "text"; inp.placeholder = "momio"; inp.autocomplete = "off"; inp.dataset.k = k + "|" + casa;
        inp.setAttribute("aria-label", `Momio de ${casa} para ${o.seleccion}`);
        if (mia) inp.value = aAmericano(Number(mia.cuota));
        const pinta = () => {
          const c = aDecimal(inp.value), [cls, txt] = veredicto(o.prob, c);
          ver.className = "veredicto " + cls; ver.textContent = inp.value.trim() && !c ? "Escribe -150, +120 o 2.20" : txt;
          inp.classList.toggle("ok", cls === "ok"); inp.classList.toggle("mal", cls === "mal");
        };
        pinta();
        inp.addEventListener("input", pinta);
        const guardar = async () => {
          const c = aDecimal(inp.value);
          if (inp.value.trim() && !c) return;
          const antes = mia ? Number(mia.cuota) : null;
          if ((c || null) === antes) return;
          try {
            await api("cotizar", { evento: p.evento, mercado: o.mk, seleccion: o.seleccion, casa, cuota: c || null });
            inp.classList.remove("guardado"); void inp.offsetWidth; inp.classList.add("guardado");
            if (c && o.prob * c - 1 >= .03 && navigator.vibrate) navigator.vibrate([10, 40, 10]);
            inp.blur(); await cargarConviene();
          } catch (e) { estado(e.message || "No se pudo guardar el momio."); }
        };
        inp.addEventListener("change", guardar);
        inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } });
        w.append(lab, inp, ver); casas.append(w);
      });
      box.append(casas);
      // lo que capturaron los demás (el mejor por casa)
      const otros = cs.filter(c => !c.mio);
      if (otros.length) {
        const ot = el("div", "cv-otros");
        CASAS_CV.concat(["Otra"]).forEach(casa => {
          const mejor = otros.filter(c => c.casa === casa).sort((a, b) => b.cuota - a.cuota)[0];
          if (!mejor) return;
          const [cls, txt] = veredicto(o.prob, Number(mejor.cuota)), ln = el("span");
          ln.append(`${mejor.nombre} vio `, el("b", "", `${aAmericano(Number(mejor.cuota))} en ${casa}`), ` · ${hace(Date.parse(mejor.creada))} · `, el("span", "veredicto " + cls, txt));
          ot.append(ln);
        });
        box.append(ot);
      }
      // votos
      const acc = el("div", "cv-acc"), mio = (vs.find(v => v.mio) || {}).voto || "";
      [["si", "👍 La apuesto"], ["no", "👎 Paso"]].forEach(([vv, txt]) => {
        const n = vs.filter(v => v.voto === vv).length, b = el("button", vv, n ? `${txt} · ${n}` : txt); b.type = "button";
        b.setAttribute("aria-pressed", String(mio === vv));
        b.onclick = async () => {
          b.disabled = true;
          try { await api("votar", { evento: p.evento, mercado: o.mk, seleccion: o.seleccion, voto: mio === vv ? "" : vv }); await cargarConviene(); }
          catch (e) { estado(e.message || "No se pudo votar."); b.disabled = false; }
        };
        acc.append(b);
      });
      const quien = vs.filter(v => !v.mio && v.voto === "si").map(v => v.nombre);
      if (quien.length) acc.append(el("span", "quienes", `La apuesta: ${quien.join(", ")}`));
      const mejorMio = cs.filter(c => c.mio).sort((a, b) => b.cuota - a.cuota)[0];
      const ap = el("button", "ap", "Lo aposté"); ap.type = "button";
      ap.onclick = () => llenarApuesta(p.partido, o.seleccion, o.prob, mejorMio ? Number(mejorMio.cuota) : 0, mejorMio && mejorMio.casa);
      acc.append(ap);
      box.append(acc);
      cuerpo.append(box);
    });
    d.append(cuerpo); cont.append(d);
  });
}
async function cargarAnalisis() {
  const cont = $("cv-analisis");
  try {
    const a = await api("analisis"); cont.innerHTML = "";
    const pct = x => x == null ? "—" : `${x > 0 ? "+" : ""}${(Number(x) * 100).toFixed(1)}%`;
    cont.append(el("p", "explica", "Con los momios que ustedes capturan (últimos 90 días): qué tan seguido cada casa paga lo que pide el bot, cuánta ventaja dejan y su margen (lo que se queda la casa). Entre más momios capturen, más confiable."));
    if (!(a.casas || []).length) { cont.append(el("p", "empty", "Todavía no hay momios capturados. Empieza en 🎯 Señales.")); return; }
    a.casas.forEach(c => {
      const box = el("div", "an-casa"); box.append(el("h3", "", c.casa));
      const k = el("div", "an-kpis");
      const kp = (lbl, val, cls = "") => { const d = el("div"); d.append(el("span", "label", lbl), el("b", cls, val)); k.append(d); };
      kp("Momios capturados", String(c.n));
      kp("Pagan lo del bot", `${Math.round(c.con_valor / c.n * 100)}%`, c.con_valor ? "pos" : "");
      kp("Ventaja promedio", pct(c.ventaja), Number(c.ventaja) >= 0 ? "pos" : "neg");
      kp("Margen de la casa", c.margen == null ? "—" : `${(Number(c.margen) * 100).toFixed(1)}%`);
      box.append(k);
      box.append(el("p", "hint", c.margen == null ? "El margen sale cuando capturan los dos (o tres) lados de un mismo mercado."
        : `Margen calculado con ${c.mercados} mercado(s) completo(s). Pinnacle suele andar en 2–3%.`));
      cont.append(box);
    });
    const tabla = (tit, filas, nombre) => {
      if (!filas.length) return;
      cont.append(el("h2", "", tit));
      const max = Math.max(...filas.map(f => f.n));
      filas.forEach(f => {
        const r = el("div", "an-fila"), bar = el("div", "barra"), i = el("i");
        i.style.width = `${f.con_valor / max * 100}%`; bar.append(i);
        r.append(el("span", "", nombre(f)), bar, el("span", "num " + (Number(f.ventaja) >= 0 ? "pos" : "neg"), `${f.con_valor}/${f.n} · ${pct(f.ventaja)}`));
        cont.append(r);
      });
    };
    tabla("Por deporte", a.deportes || [], f => `${DEP(f.deporte)} ${f.deporte.split("_").pop().toUpperCase()}`);
    tabla("Por mercado", a.mercados || [], f => NOMBRE_MK[f.mercado] || f.mercado);
    if ((a.top || []).length) {
      cont.append(el("h2", "", "🏅 Los mejores momios encontrados"));
      a.top.filter(t => t.ventaja > 0).forEach(t => {
        const r = el("div", "res gana"), tx = el("div");
        tx.append(el("div", "sel", `${t.seleccion} · ${aAmericano(Number(t.cuota))} en ${t.casa}`), el("div", "meta", `${t.partido} · lo vio ${t.nombre}`));
        r.append(tx, el("div", "amt num pos", pct(t.ventaja))); cont.append(r);
      });
    }
    const v = a.votos || {};
    if (v.si || v.no) cont.append(el("p", "hint", `🗳 Votos: ${v.si} “la apuesto” · ${v.no} “paso”.`));
  } catch (e) { cont.innerHTML = ""; cont.append(el("p", "empty", e.message || "No se pudo cargar el análisis.")); }
}
document.querySelectorAll("[data-c]").forEach(b => b.addEventListener("click", () => {
  convSub = b.dataset.c;
  document.querySelectorAll("[data-c]").forEach(x => x.setAttribute("aria-selected", String(x === b)));
  $("cv-senales").hidden = convSub !== "senales"; $("cv-analisis").hidden = convSub !== "analisis";
  cargarConviene();
}));
document.querySelectorAll("[data-cf]").forEach(b => b.addEventListener("click", () => {
  convFiltro = b.dataset.cf;
  document.querySelectorAll("[data-cf]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  if (conv) pintarConviene();
}));
document.addEventListener("visibilitychange", () => { if (!document.hidden && vista === "conviene" && listo) cargarConviene(); });
$("ir-conviene").addEventListener("click", () => irA("conviene"));

// ---------------------------------------------------------------- retiros y depósitos (banca del bot y apuestas normales)
let movs = { neto: 0, libre: { depositado: 0, retirado: 0 }, lista: [] }, movTipo = "retiro", movCartera = "bot";
function filaMov(m) {
  const r = el("div", "mov"), t = el("div");
  t.append(el("b", "", m.tipo === "retiro" ? "💸 Retiro" : "➕ Depósito"), el("div", "meta", `${fecha(Date.parse(m.creada))}${m.nota ? " · " + m.nota : ""}`));
  const x = el("button", "bitacora-escritura", "Anular"); x.type = "button";
  x.onclick = async () => {
    if (x.dataset.ok !== "1") { x.dataset.ok = "1"; x.textContent = "¿Seguro?"; return; }
    await hacer("mov_anular", { id: m.id }, "No se pudo anular.");
  };
  r.append(t, el("span", m.tipo === "retiro" ? "num neg" : "num pos", (m.tipo === "retiro" ? "-" : "+") + fmt(Number(m.monto))), x);
  return r;
}
function gananciaNormal() { return apuestas.filter(b => b.cartera === "normal").reduce((s, b) => s + ganancia(b), 0); }
function enJuegoNormal() { return apuestas.filter(b => b.cartera === "normal" && b.resultado === "pendiente").reduce((s, b) => s + b.monto, 0); }
function saldoNormal() { const l = movs.libre || {}; return Number(l.depositado || 0) - Number(l.retirado || 0) + gananciaNormal(); }
function pintarMovs() {
  const lista = movs.lista || [], bot = lista.filter(m => (m.cartera || "bot") === "bot"), lib = lista.filter(m => m.cartera === "libre");
  const c = $("movs");
  if (c) { c.innerHTML = ""; if (!bot.length) c.append(el("p", "hint", "Sin retiros ni depósitos.")); bot.forEach(m => c.append(filaMov(m))); }
  const cn = $("movs-n"); cn.innerHTML = ""; lib.forEach(m => cn.append(filaMov(m)));
  $("n-movs-wrap").hidden = !lib.length;
  const l = movs.libre || {};
  $("n-saldo").hidden = !lib.length;
  $("n-saldo-v").textContent = fmt(saldoNormal());
  $("n-saldo-v").className = "num " + (saldoNormal() < 0 ? "neg" : "");
  $("n-saldo-det").textContent = `Depositado ${fmt(Number(l.depositado || 0))} · retirado ${fmt(Number(l.retirado || 0))} · ganancia ${sign(gananciaNormal())}` +
    (enJuegoNormal() ? ` · en juego ${fmt(enJuegoNormal())}` : "");
}
function disponibleBot() {
  const bot = apuestas.filter(b => b.cartera === "bot");
  return bancaBotActual() - bot.filter(b => b.resultado === "pendiente").reduce((s, b) => s + b.monto, 0);
}
function abrirMov(tipo, cartera) {
  movTipo = tipo; movCartera = cartera;
  const f = $("mov-form");
  // el mismo formulario se muestra en la portada de la sección donde estás
  const ancla = cartera === "libre" ? $("n-mov-btns") : $("btn-retiro").parentElement;
  ancla.after(f);
  $("mov-tit").textContent = (tipo === "retiro" ? "💸 ¿Cuánto retiraste a tu tarjeta?" : "➕ ¿Cuánto depositaste?") + (cartera === "libre" ? " (apuestas normales)" : "");
  $("mov-nota").placeholder = tipo === "retiro" ? "A mi tarjeta" : "Recarga";
  f.hidden = false; $("mov-monto").value = ""; prevMov(); setTimeout(() => $("mov-monto").focus(), 50);
}
function prevMov() {
  const m = parseFloat($("mov-monto").value);
  if (movCartera === "libre") {
    const act = saldoNormal(), disp = act - enJuegoNormal();
    if (!(m > 0)) { $("mov-prev").textContent = movTipo === "retiro" ? `Saldo disponible: ${fmt(disp)}` : `Saldo actual: ${fmt(act)}`; return; }
    const nueva = movTipo === "retiro" ? act - m : act + m;
    $("mov-prev").textContent = `Tu saldo de apuestas normales pasa de ${fmt(act)} a ${fmt(nueva)}.` +
      (movTipo === "retiro" && m > disp + .001 ? " ⚠️ Es más de lo que tienes registrado; si depositaste antes, regístralo también." : "");
    return;
  }
  const act = bancaBotActual();
  if (!(m > 0)) { $("mov-prev").textContent = movTipo === "retiro" ? `Disponible para retirar: ${fmt(disponibleBot())}` : ""; return; }
  const nueva = movTipo === "retiro" ? act - m : act + m;
  $("mov-prev").textContent = movTipo === "retiro" && m > disponibleBot() + .001
    ? `⚠️ Solo tienes ${fmt(disponibleBot())} disponibles (lo demás está en juego).`
    : `Tu banca del bot pasa de ${fmt(act)} a ${fmt(nueva)}. Los montos sugeridos se ajustan solos.`;
}
$("btn-retiro").addEventListener("click", () => abrirMov("retiro", "bot"));
$("btn-dep").addEventListener("click", () => abrirMov("deposito", "bot"));
$("btn-retiro-n").addEventListener("click", () => abrirMov("retiro", "libre"));
$("btn-dep-n").addEventListener("click", () => abrirMov("deposito", "libre"));
$("mov-cancel").addEventListener("click", () => { $("mov-form").hidden = true; });
$("mov-monto").addEventListener("input", prevMov);
$("mov-form").addEventListener("submit", async e => {
  e.preventDefault();
  const m = parseFloat($("mov-monto").value);
  if (!(m > 0)) { estado("Escribe el monto."); return; }
  $("mov-ok").disabled = true;
  const ok = await hacer("mov_crear", { tipo: movTipo, monto: m, nota: $("mov-nota").value.trim(), cartera: movCartera }, "No se pudo guardar.");
  $("mov-ok").disabled = false;
  if (ok) { $("mov-form").hidden = true; estado(movTipo === "retiro" ? "💸 Retiro guardado." : "➕ Depósito guardado."); setTimeout(() => estado(""), 3000); }
});

// ---------------------------------------------------------------- checador rápido
async function checar(texto) {
  const res = $("ck-res"); res.innerHTML = "";
  if (!texto.trim()) return;
  $("ck-btn").disabled = true;
  try {
    const r = await api("checar", { texto, casa: $("ck-casa").value });
    if (!r.ops.length) { res.append(el("p", "empty", "No encontré esa apuesta entre las señales vigentes del bot. Escribe el nombre como sale en la lista de abajo.")); }
    else if (!r.claro) {
      res.append(el("p", "hint", "¿Cuál de estas?"));
      const ops = el("div", "club-ops");
      r.ops.forEach(o => { const b = el("button", "", `${o.seleccion} · ${o.partido}`); b.type = "button";
        b.onclick = () => { const t = `${o.seleccion} ${aAmericano(r.cuota)}`; $("ck-texto").value = t; checar(t); }; ops.append(b); });
      res.append(ops);
    } else {
      const o = r.ops[0], c = el("div", "ck-card " + o.nivel);
      c.append(el("div", "tit", o.titulo), el("div", "sel", `${o.seleccion} · ${DEP(o.deporte)} ${o.partido}`));
      const kp = el("div", "kp");
      [["Momio ingresado", aAmericano(r.cuota)], ["Momio del modelo", aAmericano(o.justa)], ["Probabilidad estimada", (o.prob * 100).toFixed(1) + "%"]]
        .forEach(([a, b]) => { const d = el("div"); d.append(el("span", "", a), el("b", "", b)); kp.append(d); });
      c.append(kp, el("div", "", o.detalle), el("small", "", o.necesitas + (r.casa ? ` · Guardado en el Comparador (${r.casa}).` : "")));
      if (o.nivel === "barata") {
        const ap = el("button", "", "Lo aposté →"); ap.type = "button"; ap.style.cssText = "justify-self:start;background:#fff;color:#0b5c3e;border:0";
        ap.onclick = () => llenarApuesta(o.partido, o.seleccion, o.prob, r.cuota, r.casa);
        c.append(ap);
        if (navigator.vibrate) navigator.vibrate([10, 40, 10]);
      }
      res.append(c);
      if (r.casa) cargarConviene();
    }
  } catch (e) { res.append(el("p", "empty", e.message || "No se pudo checar.")); }
  $("ck-btn").disabled = false;
}
$("ck-form").addEventListener("submit", e => { e.preventDefault(); checar($("ck-texto").value); });

// ---------------------------------------------------------------- 🔮 Gurú
let guruDatos = null, guruFiltro = "todos", dueloModelo = "dc";
const DEP_G = { futbol: "⚽", nfl: "🏈", nba: "🏀", mlb: "⚾" };
async function cargarGuru() {
  try { guruDatos = await api("guru"); pintarGuru(); }
  catch (e) { $("g-lista").innerHTML = ""; $("g-lista").append(el("p", "empty", e.message || "No se pudo cargar el gurú.")); }
}
function pctx(x) { return x == null ? "—" : Math.round(Number(x) * 100) + "%"; }
function barra(pl, pe, pv, chica) {
  const b = el("div", "g-barra" + (chica ? " m" : ""));
  [["l", pl], ["e", pe], ["v", pv]].forEach(([c, p]) => {
    if (p == null) return;
    const sp = el("span", c, Number(p) >= .12 ? pctx(p) : ""); sp.style.width = "0%"; b.append(sp);
    requestAnimationFrame(() => requestAnimationFrame(() => { sp.style.width = (Number(p) * 100) + "%"; }));
  });
  return b;
}
function pintarGuru() {
  pintarDuelo();
  pintarProximos();
}
function pintarDuelo() {
  const esXg = dueloModelo === "xg";
  const d = (esXg ? guruDatos.duelo_xg : guruDatos.duelo) || {}, n = Number(d.n || 0);
  const mini = $("duelo-mini");
  if (mini) { const dd = guruDatos.duelo || {}; mini.textContent = dd.n ? `🔮 ${dd.aciertos_guru || 0} vs 📌 ${dd.aciertos_pinnacle || 0} en ${dd.n} partidos · Ver el duelo ›` : "🔮 vs 📌 ¿Quién atina más? Ver el duelo ›"; }
  $("g-n").textContent = (esXg ? "🧪 xG · " : "") + (n === 1 ? "último partido" : n ? `últimos ${n} partidos` : "aún sin partidos calificados");
  $("g-ag").textContent = d.aciertos_guru || 0; $("g-ap").textContent = d.aciertos_pinnacle || 0;
  const tot = (d.guru_mas_cerca || 0) + (d.pinnacle_mas_cerca || 0);
  $("g-tira-g").style.width = tot ? (d.guru_mas_cerca / tot * 100) + "%" : "50%";
  $("g-tira-p").style.width = tot ? (d.pinnacle_mas_cerca / tot * 100) + "%" : "50%";
  $("g-cerca").textContent = `Más cerca del resultado: 🔮 ${d.guru_mas_cerca || 0} · 📌 ${d.pinnacle_mas_cerca || 0}`;
  $("g-ll").textContent = d.logloss_guru != null ? `Error (log-loss): 🔮 ${Number(d.logloss_guru).toFixed(3)} · 📌 ${Number(d.logloss_pinnacle).toFixed(3)}` : "";
  // 🟣 Polymarket: tercera opinión, solo en los partidos donde había mercado antes de empezar
  const hp = ((esXg ? guruDatos.historial_xg : guruDatos.historial) || []).filter(p => p.res && p.datos && p.datos.poly && p.datos.poly.L != null);
  if (hp.length) {
    const ll = q => -Math.log(Math.max(.01, Number(q) || 0));
    const top = o => Object.entries(o).filter(([k, v]) => v != null && "LEV".includes(k)).sort((a, b) => b[1] - a[1])[0][0];
    let aP = 0, lP = 0, aM = 0, lM = 0, nM = 0;
    hp.forEach(p => { const q = p.datos.poly; if (top(q) === p.res) aP++; lP += ll(q[p.res]);
      if (p.mercado && p.mercado.L != null) { nM++; if (top(p.mercado) === p.res) aM++; lM += ll(p.mercado[p.res]); } });
    $("g-poly").textContent = `🟣 Polymarket: ${aP} de ${hp.length} · log-loss ${(lP / hp.length).toFixed(3)}` + (nM ? ` (📌 en esos mismos: ${aM} de ${nM} · ${(lM / nM).toFixed(3)})` : "");
  } else $("g-poly").textContent = "🟣 Polymarket se suma como tercera opinión en cuanto se califiquen los primeros partidos con su precio.";
  $("g-veredicto").textContent = n < 30 ? `${n === 1 ? "Va 1 partido comparado" : `Van ${n} partidos comparados`}. Con menos de 30 todavía es suerte; a los 200 ya dice algo.`
    : Number(d.logloss_guru) < Number(d.logloss_pinnacle) ? "🔮 El gurú va ganando: sus probabilidades se acercan más a lo que pasa. Vale la pena tomarlo en cuenta."
    : "📌 Pinnacle va ganando (lo normal). Usa al gurú solo como segunda opinión.";
  pintarHistGuru();
}
function pintarProximos() {
  const esXg = guruFiltro === "xg";
  const cont = $("g-lista"); cont.innerHTML = "";
  const ahora = Date.now();
  const dif = p => {
    if (!p.mercado) return null;
    const ops = [["L", p.p_local, p.local], ["E", p.p_empate, "Empate"], ["V", p.p_visita, p.visita]].filter(x => x[1] != null && p.mercado[x[0]] != null);
    return ops.map(([k, pg, nom]) => ({ k, nom, d: Number(pg) - Number(p.mercado[k]) })).sort((a, b) => b.d - a.d)[0];
  };
  let lista = (guruDatos.lista || []).filter(p => Date.parse(p.inicio) > ahora - 3 * 3600e3 && !p.res && ((p.modelo === "xG") === esXg));
  if (esXg) {
    const nota = el("p", "explica", "🧪 Gurú xG (experimental, va aparte): en lugar de los goles, mide qué tan peligroso es cada equipo con sus tiros (a puerta, bloqueados y desviados, de ESPN) del último año. Liga MX y las 5 grandes. Tiene su propio marcador contra Pinnacle y no se mezcla con el Gurú normal.");
    cont.append(nota);
  }
  if (guruFiltro === "valor") lista = lista.filter(p => (dif(p) || { d: 0 }).d >= .04);
  else if (guruFiltro !== "todos" && !esXg) lista = lista.filter(p => p.deporte === guruFiltro);
  if (!lista.length) cont.append(el("p", "empty", esXg ? "Sin pronósticos xG por ahora (Liga MX, Premier, LaLiga, Serie A, Bundesliga y Ligue 1)." : guruFiltro === "valor" ? "Ningún partido donde el gurú y Pinnacle difieran 4 puntos o más."
    : "Sin pronósticos por ahora. Se calculan después de cada escaneo (7:25 y 18:25)."));
  let liga = null;
  lista.forEach(p => {
    if (p.liga !== liga) { liga = p.liga; cont.append(el("div", "liga-cab", `${DEP_G[p.deporte] || ""} ${p.liga}`)); }
    const dd = dif(p), c = el("div", "g-card" + (dd && dd.d >= .04 ? " valor" : ""));
    const eq = el("div", "g-eqs"), lado = (n, l) => { const x = el("div"); if (okUrl(l)) x.append(imagen(l)); x.append(el("span", "", n)); return x; };
    eq.append(lado(p.local, p.logo_local), el("div", "mid", cuando(p.inicio)), lado(p.visita, p.logo_visita));
    c.append(eq);
    c.append(el("div", "g-et", ""), barra(p.p_local, p.p_empate, p.p_visita));
    const et = c.querySelector(".g-et"); et.append(el("span", "", (p.modelo === "xG" ? "🧪 Gurú xG" : "🔮 Gurú (" + (p.modelo || "") + ")")), el("span", "", p.p_empate != null ? "Local · Empate · Visita" : "Local · Visita"));
    if (p.mercado) {
      const et2 = el("div", "g-et"); et2.append(el("span", "", "📌 Pinnacle"), el("span", "", ""));
      c.append(et2, barra(p.mercado.L, p.mercado.E, p.mercado.V, true));
    }
    const pq = (p.datos || {}).poly;
    if (pq && pq.L != null) {
      const et3 = el("div", "g-et"); et3.append(el("span", "", "🟣 Polymarket"), el("span", "", pq.vol ? `$${Number(pq.vol).toLocaleString("es-MX")} negociados` : ""));
      c.append(et3, barra(pq.L, p.p_empate != null ? pq.E : null, pq.V, true));
    }
    const ch = el("div", "g-chips"), x = p.datos || {};
    if (x.xg_local != null) ch.append(el("span", "", `Goles esperados ${x.xg_local} – ${x.xg_visita}`), el("span", "", `Más de 2.5: ${pctx(x.over25)}`),
      el("span", "", `Ambos anotan: ${pctx(x.btts)}`), el("span", "", `Marcador probable ${x.marcador} (${pctx(x.p_marcador)})`));
    if (x.elo_local != null) ch.append(el("span", "", `Elo ${x.elo_local} vs ${x.elo_visita}`));
    if (x.spread != null) ch.append(el("span", "", `Hándicap justo local ${x.spread > 0 ? "+" : ""}${x.spread}`));
    if (dd && dd.d >= .04) ch.prepend(el("span", "hot", `🔥 El gurú ve más a ${dd.nom} (+${Math.round(dd.d * 100)} pts que Pinnacle)`));
    if (!p.mercado) ch.append(el("span", "", "Sin línea de Pinnacle para comparar"));
    c.append(ch);
    const fav = [["L", p.p_local, p.local], ["E", p.p_empate, "Empate"], ["V", p.p_visita, p.visita]].filter(y => y[1] != null).sort((a, b) => b[1] - a[1])[0];
    const pick = dd && dd.d >= .04 ? dd.nom : fav[2], pp = dd && dd.d >= .04 ? { L: p.p_local, E: p.p_empate, V: p.p_visita }[dd.k] : fav[1];
    const bt = el("button", "", `🔎 Checar momio de ${pick}`); bt.type = "button"; bt.style.cssText = "justify-self:start;padding:6px 11px;font-size:.8rem;border-radius:999px";
    bt.onclick = () => { irA("conviene"); $("ck-texto").value = pick + " "; $("ck-texto").focus(); estado(`👉 Escribe el momio que te dan. Según el gurú lo mínimo sería ${aAmericano(1 / Number(pp) * 1.04)}.`); setTimeout(() => estado(""), 6000); };
    c.append(bt);
    cont.append(c);
  });
}
let gHistFiltro = "todos", gHistTodos = false;
// "Visita X – Y Local" → [goles local, goles visita]
function golesLV(p) {
  const mm = String(p.marcador || "").match(/^(.*?)\s+(\d+)\s*[–-]\s*(\d+)\s+(.*)$/);
  if (!mm) return null;
  const a = capNorm(mm[1]), b = capNorm(mm[4]), loc = capNorm(p.local);
  const primeroEsLocal = a && loc && (a.includes(loc) || loc.includes(a)) && !(b.includes(loc) && b.length > a.length);
  return primeroEsLocal ? [Number(mm[2]), Number(mm[3])] : [Number(mm[3]), Number(mm[2])];
}
function pintarHistGuru() {
  const esXg = dueloModelo === "xg";
  const h = $("g-hist"); h.innerHTML = "";
  const hist = (esXg ? guruDatos.historial_xg : guruDatos.historial) || [];
  const NOM = (p, k) => ({ L: p.local, E: "Empate", V: p.visita })[k];
  const filas = hist.map(p => {
    const g = { L: Number(p.p_local), E: p.p_empate == null ? null : Number(p.p_empate), V: Number(p.p_visita) };
    const m = p.mercado && p.mercado.L != null ? { L: Number(p.mercado.L), E: p.mercado.E == null ? null : Number(p.mercado.E), V: Number(p.mercado.V) } : null;
    const tope = o => Object.entries(o).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1])[0][0];
    const k = p.res, fg = tope(g), fm = m ? tope(m) : null;
    const pg = g[k] || 0, pm = m ? m[k] || 0 : null;
    const q = p.datos && p.datos.poly && p.datos.poly.L != null ? { L: Number(p.datos.poly.L), E: p.datos.poly.E == null ? null : Number(p.datos.poly.E), V: Number(p.datos.poly.V) } : null;
    const fq = q ? tope(q) : null;
    return { p, g, m, k, fg, fm, q, fq, okQ: q ? fq === k : null, okG: fg === k, okM: m ? fm === k : null, cerca: m ? (pg > pm + .005 ? "g" : pm > pg + .005 ? "m" : "=") : null, pg, pm };
  });
  const conM = filas.filter(f => f.m);
  const ex = { m: 0, mo: 0, o: 0, oo: 0, b: 0, bo: 0 };
  filas.forEach(f => { const p = f.p, d = p.datos || {}, g = golesLV(p); if (p.deporte !== "futbol" || !d.marcador || !g) return;
    const [gl, gv] = g, [x, y] = String(d.marcador).split("-").map(Number);
    ex.m++; if (x === gl && y === gv) ex.mo++;
    if (isFinite(Number(d.over25))) { ex.o++; if ((Number(d.over25) >= .5) === (gl + gv >= 3)) ex.oo++; }
    if (isFinite(Number(d.btts))) { ex.b++; if ((Number(d.btts) >= .5) === (gl > 0 && gv > 0)) ex.bo++; } });
  $("g-hist-extra").innerHTML = ex.m ? `<span>🔮 Marcador exacto: <b>${ex.mo}/${ex.m}</b></span><span>Más/menos de 2.5: <b>${ex.oo}/${ex.o}</b></span><span>Ambos anotan: <b>${ex.bo}/${ex.b}</b></span>` : "";
  $("g-hist-n").textContent = filas.length ? `${filas.length} partido(s) · 🔮 ${filas.filter(f => f.okG).length} · 📌 ${conM.filter(f => f.okM).length}${conM.length < filas.length ? ` (de ${conM.length} con línea)` : ""}` : "";
  let lista = filas;
  if (gHistFiltro === "guru") lista = filas.filter(f => f.okG);
  if (gHistFiltro === "pinn") lista = filas.filter(f => f.okM);
  if (gHistFiltro === "ninguno") lista = filas.filter(f => !f.okG && !f.okM);
  if (!filas.length) { h.append(el("p", "empty", "Todavía no hay partidos terminados. En cuanto acabe el primero aparece aquí con lo que dijo cada uno.")); $("g-hist-mas").hidden = true; return; }
  if (!lista.length) h.append(el("p", "empty", "Ningún partido con ese filtro."));
  const MAX = 8, ver = gHistTodos ? lista : lista.slice(0, MAX);
  ver.forEach(f => {
    const p = f.p, c = el("div", "gh");
    const fecha = new Date(p.inicio).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
    const res = f.k === "E" ? "Empate" : `Ganó ${NOM(p, f.k)}`;
    // el marcador viene como "Visita X – Y Local": lo acomodamos local primero
    const gg = golesLV(p), gl = gg ? gg[0] : null, gv = gg ? gg[1] : null;
    const marc = gl != null ? `${admEsc(p.local)} <span class="num">${gl} – ${gv}</span> ${admEsc(p.visita)}` : `${admEsc(p.local)} vs ${admEsc(p.visita)} <span class="num">${admEsc(p.marcador || "")}</span>`;
    // en futbol el gurú también da marcador, más de 2.5 y ambos anotan
    let extras = "";
    const d = p.datos || {};
    if (p.deporte === "futbol" && gl != null && d.marcador) {
      const [ml, mv] = String(d.marcador).split("-").map(Number);
      const tot = gl + gv, over = Number(d.over25), btts = Number(d.btts);
      const chip = (ok, txt) => `<span class="gh-chip ${ok ? "ok" : "no"}">${ok ? "✓" : "✗"} ${txt}</span>`;
      extras = `<div class="gh-extras"><small>🔮 Además el Gurú dijo:</small>
        ${chip(ml === gl && mv === gv, `Marcador ${d.marcador}${d.p_marcador ? ` (${pctx(d.p_marcador)})` : ""}`)}
        ${isFinite(over) ? chip((over >= .5) === (tot >= 3), `${over >= .5 ? "Más" : "Menos"} de 2.5 goles (${pctx(over >= .5 ? over : 1 - over)})`) : ""}
        ${isFinite(btts) ? chip((btts >= .5) === (gl > 0 && gv > 0), `${btts >= .5 ? "Sí" : "No"} anotan ambos (${pctx(btts >= .5 ? btts : 1 - btts)})`) : ""}</div>`;
    }
    c.innerHTML = `<div class="gh-cab"><b>${marc}</b><small>${DEP_G[p.deporte] || ""} ${admEsc(p.liga)} · ${fecha}</small></div>
      <div class="gh-res">Resultado: <b>${admEsc(res)}</b></div>
      <div class="gh-q ${f.okG ? "ok" : "no"}"><span>🔮 Gurú dijo <b>${admEsc(NOM(p, f.fg))}</b> (${pctx(f.g[f.fg])})</span><span class="gh-v">${f.okG ? "✓ acertó" : "✗ falló"}</span>
        <small>Al resultado real le daba ${pctx(f.pg)}</small></div>
      ${f.m ? `<div class="gh-q ${f.okM ? "ok" : "no"}"><span>📌 Pinnacle dijo <b>${admEsc(NOM(p, f.fm))}</b> (${pctx(f.m[f.fm])})</span><span class="gh-v">${f.okM ? "✓ acertó" : "✗ falló"}</span>
        <small>Al resultado real le daba ${pctx(f.pm)}</small></div>
        <div class="gh-cerca">${f.cerca === "g" ? "🔮 El Gurú estuvo más cerca" : f.cerca === "m" ? "📌 Pinnacle estuvo más cerca" : "🤝 Empatados"}</div>`
        : `<div class="gh-q sin"><span>📌 Pinnacle: sin línea</span><small>El bot no escaneó momios de este partido, así que no cuenta para el duelo.</small></div>`}${f.q ? `
      <div class="gh-q ${f.okQ ? "ok" : "no"}"><span>🟣 Polymarket dijo <b>${admEsc(NOM(p, f.fq))}</b> (${pctx(f.q[f.fq])})</span><span class="gh-v">${f.okQ ? "✓ acertó" : "✗ falló"}</span>
        <small>Al resultado real le daba ${pctx(f.q[f.k])}</small></div>` : ""}${extras}`;
    h.append(c);
  });
  const mas = $("g-hist-mas"); mas.hidden = lista.length <= MAX;
  mas.textContent = gHistTodos ? "▲ Mostrar menos" : `▼ Ver los ${lista.length}`;
  mas.onclick = () => { gHistTodos = !gHistTodos; pintarHistGuru(); };
}
document.querySelectorAll("#g-hist-filtro [data-h]").forEach(b => b.onclick = () => {
  gHistFiltro = b.dataset.h; gHistTodos = false;
  document.querySelectorAll("#g-hist-filtro [data-h]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  if (guruDatos) pintarHistGuru();
});
$("g-ver-hist").onclick = () => $("g-hist-sec").scrollIntoView({ behavior: "smooth" });

// Botones + / − para el momio: el teclado numérico del celular no tiene esos signos
function activarSignos(c) {
  if (!c || c.dataset.listo) return; c.dataset.listo = "1";
  const inp = c.querySelector("input"), bs = c.querySelectorAll("[data-signo]");
  const marcar = () => { const t = inp.value.trim(); bs.forEach((b) => b.setAttribute("aria-pressed", String(t.startsWith(b.dataset.signo) || (b.dataset.signo === "-" && t.startsWith("−"))))); };
  bs.forEach((b) => b.addEventListener("click", () => {
    const num = inp.value.replace(/[^0-9.,]/g, "");
    inp.value = b.dataset.signo + num;
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    marcar(); inp.focus();
    try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
  }));
  inp.addEventListener("input", marcar); marcar();
}
document.querySelectorAll(".momio-campo").forEach(activarSignos);
// ---------------------------------------------------------------- 🧮 La matemática (sin humo)
const MT_MARGEN = 0.06;                // margen típico por selección en casas mexicanas
const mtEsParlay = (b) => /parlay|combinad/i.test(b.seleccion + " " + b.partido) || /\S\s\+\s\S/.test(b.seleccion);
const mtPiernas = (b) => Math.max(2, (b.seleccion.match(/\s\+\s/g) || []).length + 1);
// probabilidad estimada de una apuesta: la del bot si existe; si no, el momio quitándole el margen típico
function mtProb(b) {
  if (b.prob) return { p: b.prob, est: false };
  const m = mtEsParlay(b) ? Math.pow(1 + MT_MARGEN, mtPiernas(b)) - 1 : MT_MARGEN;
  return { p: Math.min(.99, (1 / b.cuota) / (1 + m)), est: true };
}
const mtCerradas = () => apuestas.filter((b) => ["gana", "pierde", "nula"].includes(b.resultado));
const mtPct = (x, d = 1) => (x * 100).toFixed(d) + "%";
const mtSign = (n) => (n > 0 ? "+" : "") + fmt(n);
const mtCls = (n) => (n > 0.004 ? "pos" : n < -0.004 ? "neg" : "");
let mtTab = "cuenta";
function mtSvg(svg) {
  svg.innerHTML = "";
  const ns = "http://www.w3.org/2000/svg";
  return (t, at) => { const n = document.createElementNS(ns, t); for (const a in at) n.setAttribute(a, at[a]); svg.append(n); return n; };
}
function pintarMate() {
  document.querySelectorAll(".mt-tabs [data-mt]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mt === mtTab)));
  document.querySelectorAll("#v-mate .mt-panel").forEach((p) => (p.hidden = p.dataset.panel !== mtTab));
  ({ cuenta: mtCuenta, impuesto: mtImpuesto, parlay: () => mtParlay(), suerte: mtSuerte, humo: mtHumo, sim: () => {}, habitos: mtHabitos, modelo: () => {} })[mtTab]();
  if (mtTab === "sim" && !$("mt-s-svg").childNodes.length) mtSimular();
}
document.querySelectorAll(".mt-tabs [data-mt]").forEach((b) => (b.onclick = () => {
  mtTab = b.dataset.mt; pintarMate();
  b.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
}));
document.querySelectorAll("#v-mate [data-ir]").forEach((b) => (b.onclick = () => {
  irA(b.dataset.ir);
  if (b.dataset.ancla) setTimeout(() => { const a = $(b.dataset.ancla); if (a) a.scrollIntoView({ behavior: "smooth" }); }, 700);
}));

// ---- 📒 Mi cuenta real
// 🎯 ¿respetas el mínimo del bot? (solo apuestas que guardaron la probabilidad del bot)
function mtDisciplina(c) {
  const conP = c.filter(b => b.prob && b.resultado !== "nula");
  if (conP.length < 3) return "";
  const arr = conP.filter(b => (b.cuotaOrig || b.cuota) * b.prob >= 1.03), aba = conP.filter(b => (b.cuotaOrig || b.cuota) * b.prob < 1.03);
  const linea = (l, t) => { if (!l.length) return `${t}: ninguna.`;
    const n = l.reduce((s, b) => s + ganancia(b), 0), ap = l.reduce((s, b) => s + b.monto, 0), w = l.filter(b => b.resultado === "gana").length;
    return `${t}: <b>${l.length}</b> (${w} ganadas) → <span class="mt-num ${mtCls(n)}">${mtSign(n)}</span> (${ap ? (n / ap * 100 > 0 ? "+" : "") + (n / ap * 100).toFixed(1) : 0}%)`; };
  const pct = Math.round(arr.length / conP.length * 100);
  return `<div class="mt-veredicto ${pct >= 70 ? "verde" : pct < 40 ? "rojo" : ""}"><b class="t">🎯 Tu disciplina con el mínimo del bot</b>
    ${pct}% de tus apuestas del bot las hiciste con valor (pagaban el mínimo o más).<br>${linea(arr, "✅ Con valor")}<br>${linea(aba, "⚠️ Abajo del mínimo")}
    <br><small>Con pocas apuestas manda la suerte; con cientos, las de "con valor" son las que aguantan.</small></div>`;
}
function mtCuenta() {
  const c = mtCerradas(), ahora = new Date();
  const neto = c.reduce((s, b) => s + ganancia(b), 0), apostado = c.reduce((s, b) => s + (b.resultado === "nula" ? 0 : b.monto), 0);
  const mes = c.filter((b) => { const d = new Date(b.cerrada || b.creada); return d.getMonth() === ahora.getMonth() && d.getFullYear() === ahora.getFullYear(); });
  const anio = c.filter((b) => new Date(b.cerrada || b.creada).getFullYear() === ahora.getFullYear());
  const nm = mes.reduce((s, b) => s + ganancia(b), 0), na = anio.reduce((s, b) => s + ganancia(b), 0);
  const gan = c.filter((b) => b.resultado === "gana"), per = c.filter((b) => b.resultado === "pierde");
  const big = $("mt-neto");
  if (!c.length) { big.innerHTML = `<small>Todavía no hay apuestas cerradas</small><p>Registra tus apuestas (las del bot y las normales, también las que pierdes) y aquí verás tu cuenta real.</p>`; }
  else big.innerHTML = `<small>Tu resultado real, todas tus apuestas</small><b class="${mtCls(neto)}">${mtSign(neto)}</b>
    <p>En ${c.length} apuestas cerradas apostaste ${fmt(apostado)}. Por cada $100 apostados ${neto >= 0 ? "ganaste" : "perdiste"} <b>${fmt(Math.abs(apostado ? neto / apostado * 100 : 0))}</b>.</p>`;
  const k = $("mt-kpis"); k.innerHTML = "";
  [[mtSign(nm), mtCls(nm), "este mes"], [mtSign(na), mtCls(na), "este año"],
   [c.length ? mtPct(gan.length / Math.max(1, gan.length + per.length), 0) : "—", "", "boletos que pegaron"],
   [apostado ? (neto / apostado * 100 > 0 ? "+" : "") + (neto / apostado * 100).toFixed(1) + "%" : "—", mtCls(neto), "rendimiento (ROI)"]].forEach(([v, cl, t]) => {
    const d = el("div"); d.append(el("b", cl, v), el("small", "", t)); k.append(d); });
  // meses
  const meses = [];
  for (let i = 11; i >= 0; i--) { const d = new Date(ahora.getFullYear(), ahora.getMonth() - i, 1); meses.push({ y: d.getFullYear(), m: d.getMonth(), n: 0, c: 0 }); }
  c.forEach((b) => { const d = new Date(b.cerrada || b.creada); const x = meses.find((q) => q.y === d.getFullYear() && q.m === d.getMonth()); if (x) { x.n += ganancia(b); x.c++; } });
  const mk = mtSvg($("mt-meses")), max = Math.max(1, ...meses.map((q) => Math.abs(q.n))), W = 320, H = 140, cero = H / 2, bw = W / 12;
  mk("line", { x1: 0, x2: W, y1: cero, y2: cero, stroke: "var(--line)" });
  meses.forEach((q, i) => {
    const h = Math.abs(q.n) / max * (H / 2 - 16);
    if (q.c) mk("rect", { x: i * bw + 4, y: q.n >= 0 ? cero - h : cero, width: bw - 8, height: Math.max(1.5, h), rx: 3, fill: q.n >= 0 ? "var(--win, #2ecc71)" : "var(--loss, #e74c3c)" });
    const t = mk("text", { x: i * bw + bw / 2, y: H - 2, "text-anchor": "middle", "font-size": 9, fill: "var(--muted)" });
    t.textContent = new Date(q.y, q.m, 1).toLocaleDateString("es-MX", { month: "short" }).slice(0, 3);
  });
  const malos = meses.filter((q) => q.c && q.n < 0).length, buenos = meses.filter((q) => q.c && q.n > 0).length;
  $("mt-meses-txt").textContent = c.length ? `${buenos} mes(es) arriba y ${malos} abajo en el último año.` : "";
  // espejo: lo que el casino enseña vs la realidad
  const premios = gan.reduce((s, b) => s + b.monto * b.cuota, 0), perdido = per.reduce((s, b) => s + b.monto, 0);
  const mayor = gan.slice().sort((a, b) => b.monto * (b.cuota - 1) - a.monto * (a.cuota - 1))[0];
  const dep = (typeof movs !== "undefined" && movs && movs.libre) ? movs.libre : null;
  $("mt-espejo").innerHTML = !c.length ? `<p class="hint">Aparece cuando tengas apuestas cerradas.</p>` : `
    <div class="mt-veredicto verde"><b class="t">🎉 Lo que presumes</b>${gan.length} boletos ganadores · cobraste <span class="mt-num">${fmt(premios)}</span>${mayor ? `<br>El más grande: ${admEsc(mayor.seleccion)} (${aAmericano(mayor.cuota)}) → ${fmt(mayor.monto * mayor.cuota)}` : ""}</div>
    <div class="mt-veredicto rojo"><b class="t">🙈 Lo que no se ve</b>${per.length} boletos perdidos · se fueron <span class="mt-num">${fmt(perdido)}</span></div>
    <div class="mt-veredicto ${neto >= 0 ? "verde" : "rojo"}"><b class="t">🧮 La cuenta completa</b>Cobrado ${fmt(premios)} − apostado ${fmt(apostado)} = <span class="mt-num ${mtCls(neto)}">${mtSign(neto)}</span></div>
    ${mtDisciplina(c)}
    ${dep && (dep.depositado || dep.retirado) ? `<div class="mt-veredicto"><b class="t">🏦 Depósitos y retiros (apuestas normales)</b>Metiste ${fmt(dep.depositado)} y sacaste ${fmt(dep.retirado)}: ${dep.retirado - dep.depositado >= 0 ? "vas arriba" : "la casa se ha quedado con"} <span class="mt-num">${fmt(Math.abs(dep.retirado - dep.depositado))}</span>.</div>` : ""}`;
  // tipos
  const grupos = { "Sencillas del bot": c.filter((b) => b.cartera === "bot" && !mtEsParlay(b)), "Sencillas por tu cuenta": c.filter((b) => b.cartera !== "bot" && !mtEsParlay(b)), "Parlays": c.filter(mtEsParlay) };
  $("mt-tipos").innerHTML = `<table class="mt-tabla"><tr><th>Tipo</th><th class="n">Apuestas</th><th class="n">Pegaron</th><th class="n">Neto</th><th class="n">ROI</th></tr>` +
    Object.entries(grupos).map(([n, l]) => { const ap = l.reduce((s, b) => s + (b.resultado === "nula" ? 0 : b.monto), 0), ne = l.reduce((s, b) => s + ganancia(b), 0);
      return `<tr><td>${n}</td><td class="n">${l.length}</td><td class="n">${l.length ? mtPct(l.filter((b) => b.resultado === "gana").length / l.length, 0) : "—"}</td><td class="n ${mtCls(ne)}">${l.length ? mtSign(ne) : "—"}</td><td class="n ${mtCls(ne)}">${ap ? (ne / ap * 100).toFixed(1) + "%" : "—"}</td></tr>`; }).join("") + `</table>`;
}

// ---- 🏦 Impuesto de la casa
function mtImpuesto() {
  const ds = [...document.querySelectorAll("[data-imp]")].map((i) => aDecimal(i.value)).filter((d) => d && d > 1);
  const r = $("mt-imp-res");
  if (ds.length < 2) r.innerHTML = `<p class="hint">Pon al menos 2 momios del mismo mercado.</p>`;
  else {
    const suma = ds.reduce((s, d) => s + 1 / d, 0), margen = suma - 1, colores = ["#4c8dff", "#9aa5b1", "#ff8a3d"];
    r.innerHTML = `<div class="mt-veredicto ${margen > 0.07 ? "rojo" : margen > 0.035 ? "amar" : "verde"}"><b class="t">La casa se queda con ${mtPct(margen / suma)} de todo lo que se apuesta aquí</b>
      Los momios suman ${mtPct(suma)} de probabilidad (debería ser 100%). ${margen > 0.07 ? "Es un mercado caro." : margen > 0.035 ? "Margen normal de casa." : "Margen bajo: buen precio."}</div>
      <div class="mt-barra">${ds.map((d, i) => `<i style="width:${(1 / d) / suma * 100}%;background:${colores[i]}"></i>`).join("")}</div>
      <table class="mt-tabla"><tr><th>Opción</th><th class="n">Te pagan</th><th class="n">Prob. justa</th><th class="n">Momio justo</th></tr>
      ${ds.map((d, i) => `<tr><td><i style="display:inline-block;width:9px;height:9px;border-radius:3px;background:${colores[i]};margin-right:6px"></i>${i + 1}</td><td class="n">${aAmericano(d)}</td><td class="n">${mtPct((1 / d) / suma)}</td><td class="n">${aAmericano(suma * d)}</td></tr>`).join("")}</table>
      <p class="hint">Momio justo = lo que pagaría una casa sin margen. Lo que te pagan de menos es el "impuesto".</p>`;
  }
  // lo que yo le he pagado
  const c = mtCerradas().filter((b) => b.resultado !== "nula");
  let costo = 0, conProb = 0, apostado = 0;
  c.forEach((b) => { const { p, est } = mtProb(b); costo += b.monto * (1 - p * b.cuota); apostado += b.monto; if (!est) conProb++; });
  $("mt-imp-mio").innerHTML = !c.length ? `<p class="hint">Aparece cuando tengas apuestas cerradas.</p>` : `
    <div class="mt-veredicto ${costo > 0 ? "rojo" : "verde"}"><b class="t">${costo > 0 ? `Aprox. ${fmt(costo)} en "impuesto" a la casa` : `Tus apuestas tenían ventaja: ${fmt(-costo)} a tu favor`}</b>
    Es lo que, en promedio, te cuestan tus ${c.length} apuestas (${fmt(apostado)} apostados) por el margen, sin importar si ganaste o perdiste.</div>
    <p class="hint">${conProb} con el % real del bot; las demás estimadas con un margen típico de ${mtPct(MT_MARGEN, 0)} por selección (más en parlays).</p>`;
}
document.querySelectorAll("[data-imp]").forEach((i) => i.addEventListener("input", mtImpuesto));

// ---- 🎰 Parlays
let mtPl = [{ m: "-150", p: "" }, { m: "+120", p: "" }, { m: "-110", p: "" }];
function mtParlayPiernas() {
  const cont = $("mt-pl-piernas"); cont.innerHTML = "";
  mtPl.forEach((x, i) => {
    const f = el("div", "mt-pierna");
    f.innerHTML = `<span>${i + 1}</span><span class="momio-campo"><input inputmode="decimal" placeholder="Momio" value="${admEsc(x.m)}" autocomplete="off"><span class="signos"><button type="button" data-signo="+">+</button><button type="button" data-signo="-">−</button></span></span>
      <input inputmode="decimal" placeholder="% real" value="${admEsc(x.p)}" aria-label="Probabilidad real %"><button type="button" class="x" aria-label="Quitar">✕</button>`;
    const [im, ip] = f.querySelectorAll("input");
    im.addEventListener("input", () => { mtPl[i].m = im.value; mtParlay(true); });
    ip.addEventListener("input", () => { mtPl[i].p = ip.value; mtParlay(true); });
    f.querySelector(".x").onclick = () => { if (mtPl.length > 2) { mtPl.splice(i, 1); mtParlay(); } };
    activarSignos(f.querySelector(".momio-campo"));
    cont.append(f);
  });
}
function mtParlay(soloRes) {
  if (!soloRes) mtParlayPiernas();
  const margen = Number($("mt-pl-margen").value), monto = parseFloat($("mt-pl-monto").value) || 0;
  const legs = mtPl.map((x) => { const d = aDecimal(x.m); const pr = parseFloat(x.p); return d ? { d, p: pr > 0 && pr < 100 ? pr / 100 : (1 / d) / (1 + margen), real: pr > 0 } : null; }).filter(Boolean);
  const r = $("mt-pl-res");
  if (legs.length < 2) { r.innerHTML = `<p class="hint">Pon al menos 2 piernas con su momio.</p>`; }
  else {
    const D = legs.reduce((s, l) => s * l.d, 1), P = legs.reduce((s, l) => s * l.p, 1), ev = P * D - 1, uno = Math.round(1 / P);
    r.innerHTML = `<div class="mt-kpis"><div><b>${aAmericano(D)}</b><small>momio del parlay</small></div><div><b>${fmt(monto * D)}</b><small>cobras si pega</small></div>
      <div><b>${mtPct(P, P < 0.01 ? 2 : 1)}</b><small>probabilidad estimada de que pegue</small></div><div><b>1 de ${uno.toLocaleString("es-MX")}</b><small>boletos así pegan</small></div></div>
      <div class="mt-veredicto ${ev < -0.1 ? "rojo" : ev < 0 ? "amar" : "verde"}"><b class="t">${ev < 0 ? `La casa se queda con ${mtPct(-ev)} de lo que apuestas` : `Tiene valor: +${mtPct(ev)}`}</b>
      En promedio, cada ${fmt(monto)} apostados en este boleto ${ev < 0 ? "pierden" : "ganan"} <span class="mt-num">${fmt(Math.abs(monto * ev))}</span>.
      ${ev < 0 ? `Para que fuera justo tendría que pagar ${aAmericano(1 / P)}.` : ""}</div>
      <p class="hint">${legs.some((l) => !l.real) ? `Las piernas sin % real se calcularon quitando ${mtPct(margen, 0)} de margen a cada una.` : "Calculado con tus % reales."}</p>`;
  }
  // tabla de cómo se acumula el margen
  $("mt-pl-tabla").innerHTML = `<table class="mt-tabla"><tr><th>Piernas</th><th class="n">Margen acumulado</th><th class="n">De cada $100</th></tr>` +
    [1, 2, 3, 4, 6, 8, 10].map((n) => { const m = 1 - Math.pow(1 / (1 + margen), n); return `<tr><td>${n}</td><td class="n">${mtPct(m)}</td><td class="n neg">−${fmt(m * 100)}</td></tr>`; }).join("") +
    `</table><p class="hint">Cada pierna trae su margen y se multiplican. Por eso las casas promocionan tanto los parlays: entre más piernas, más se quedan. Un parlay grande puede pegar (¡y qué bonito!), pero a la larga cuesta más de lo que paga.</p>`;
}
$("mt-pl-mas").onclick = () => { if (mtPl.length < 12) { mtPl.push({ m: "", p: "" }); mtParlay(); } };
$("mt-pl-margen").onchange = () => mtParlay(true);
$("mt-pl-monto").oninput = () => mtParlay(true);

// ---- 🍀 ¿Suerte o habilidad?
function mtSuerte() {
  const c = mtCerradas().filter((b) => b.resultado !== "nula").sort((a, b) => (a.cerrada || a.creada) - (b.cerrada || b.creada));
  const svg = $("mt-suerte"), txt = $("mt-suerte-txt");
  if (c.length < 3) { svg.innerHTML = ""; txt.innerHTML = `<p class="hint">Con al menos 3 apuestas cerradas aparece la gráfica.</p>`; $("mt-boletos").innerHTML = ""; return; }
  let r = 0, e = 0, v = 0, est = 0; const pts = [{ r: 0, e: 0, s: 0 }];
  c.forEach((b) => { const { p, est: es } = mtProb(b); if (es) est++; r += ganancia(b); e += b.monto * (p * b.cuota - 1); v += b.monto * b.monto * b.cuota * b.cuota * p * (1 - p); pts.push({ r, e, s: Math.sqrt(v) }); });
  const mk = mtSvg(svg), W = 320, H = 150;
  const lo = Math.min(...pts.map((p) => Math.min(p.r, p.e - 1.64 * p.s))), hi = Math.max(...pts.map((p) => Math.max(p.r, p.e + 1.64 * p.s)));
  const x = (i) => i / (pts.length - 1) * W, y = (val) => H - 6 - (val - lo) / ((hi - lo) || 1) * (H - 12);
  mk("polygon", { points: pts.map((p, i) => `${x(i)},${y(p.e + 1.64 * p.s)}`).concat(pts.slice().reverse().map((p, j) => `${x(pts.length - 1 - j)},${y(p.e - 1.64 * p.s)}`)).join(" "), fill: "var(--accent)", "fill-opacity": ".15" });
  mk("line", { x1: 0, x2: W, y1: y(0), y2: y(0), stroke: "var(--line)", "stroke-dasharray": "2 3" });
  mk("polyline", { points: pts.map((p, i) => `${x(i)},${y(p.e)}`).join(" "), fill: "none", stroke: "var(--muted)", "stroke-width": 1.6, "stroke-dasharray": "5 4", "vector-effect": "non-scaling-stroke" });
  mk("polyline", { points: pts.map((p, i) => `${x(i)},${y(p.r)}`).join(" "), fill: "none", stroke: "var(--accent)", "stroke-width": 2.6, "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" });
  const ult = pts[pts.length - 1], z = ult.s ? (ult.r - ult.e) / ult.s : 0;
  const ver = z > 1.64 ? ["verde", "Vas arriba de lo esperado más de lo que explica la suerte normal", "Puede ser habilidad (o una racha muy buena). Con más apuestas se confirma."]
    : z < -1.64 ? ["rojo", "Vas peor de lo esperado, más allá de la mala suerte normal", "Revisa a qué momios estás apostando: quizá tomas precios más bajos de lo que valen."]
    : ["amar", "Tu resultado está dentro de lo que explica la suerte", ult.e < 0 ? "Matemáticamente tus apuestas tienen valor negativo: a la larga, lo esperado es perder." : "Tus apuestas tienen valor positivo: si sigues así, a la larga deberías ir arriba."];
  txt.innerHTML = `<div class="mt-kpis"><div><b class="${mtCls(ult.r)}">${mtSign(ult.r)}</b><small>lo que llevas</small></div><div><b class="${mtCls(ult.e)}">${mtSign(ult.e)}</b><small>lo que "debías" llevar</small></div></div>
    <div class="mt-veredicto ${ver[0]}"><b class="t">${ver[1]}</b>${ver[2]}<br><small>Diferencia de ${Math.abs(z).toFixed(1)} desviaciones (más de 1.6 ya no es solo suerte).</small></div>
    ${est ? `<p class="hint">${est} de ${c.length} apuestas no tenían % del bot: las estimé quitando el margen típico.</p>` : ""}`;
  // boletos más difíciles que pegaron
  const top = c.filter((b) => b.resultado === "gana").map((b) => ({ b, p: mtProb(b).p })).sort((a, b) => a.p - b.p).slice(0, 5);
  $("mt-boletos").innerHTML = top.length ? top.map(({ b, p }) => `<div class="mt-pick barata"><b>${admEsc(b.seleccion)}</b><span>${aAmericano(b.cuota)} · apostaste ${fmt(b.monto)} → cobraste ${fmt(b.monto * b.cuota)}</span>
      <small>Tenía ${mtPct(p, p < .01 ? 2 : 1)} de pegar: <b>1 de cada ${Math.round(1 / p)}</b> boletos así gana.</small></div>`).join("") +
    `<p class="hint">Los boletos grandes sí pegan… de vez en cuando. Lo que la casa no te dice es cuántos así perdiste antes.</p>` : `<p class="hint">Aquí aparecen tus boletos ganadores más difíciles.</p>`;
}

// ---- 💨 Detector de humo
function mtHumo() {
  const a = parseFloat($("mt-h-acierto").value) / 100, d = aDecimal($("mt-h-momio").value), r = $("mt-h-res");
  if (!(a > 0 && a <= 1) || !d) { r.innerHTML = `<p class="hint">Pon el % de aciertos y el momio.</p>`; return; }
  const equilibrio = 1 / d, roi = a * d - 1;
  let cls, t, txt;
  if (roi > 0.25) { cls = "rojo"; t = "💨 Humo casi seguro"; txt = `Con ${mtPct(a, 0)} de aciertos a ${aAmericano(d)} ganaría ${mtPct(roi, 0)} de todo lo que apuesta. Los mejores apostadores profesionales del mundo ganan entre 2% y 8% a la larga. Si fuera cierto, las casas ya lo habrían limitado.`; }
  else if (roi > 0.08) { cls = "amar"; t = "🤨 Muy difícil de creer"; txt = `Promete ${mtPct(roi, 0)} de ganancia. Es posible en una racha corta, pero no sostenido. Pídele su historial COMPLETO con fechas y momios.`; }
  else if (roi > 0) { cls = "verde"; t = "✅ Es posible (si lo demuestra)"; txt = `${mtPct(roi, 1)} de ganancia es realista para alguien bueno. Aun así, exige historial completo y verificable.`; }
  else { cls = "rojo"; t = "📉 Ni siquiera gana"; txt = `A ${aAmericano(d)} necesitas acertar ${mtPct(equilibrio)} solo para no perder. Con ${mtPct(a, 0)} pierde ${mtPct(-roi)} de lo que apuesta.`; }
  r.innerHTML = `<div class="mt-veredicto ${cls}"><b class="t">${t}</b>${txt}</div>
    <p class="hint">A ${aAmericano(d)} se necesita acertar <b>${mtPct(equilibrio)}</b> para quedar tablas. Un "${mtPct(a, 0)} de aciertos" solo significa algo si dice a qué momio.</p>`;
}
["mt-h-acierto", "mt-h-momio"].forEach((id) => $(id).addEventListener("input", mtHumo));
$("mt-h-revisar").onclick = async () => {
  const lineas = $("mt-h-picks").value.split(/\n+/).map((s) => s.trim()).filter(Boolean).slice(0, 12), out = $("mt-h-picks-res");
  if (!lineas.length) { out.innerHTML = `<p class="hint">Pega al menos un pick con su momio.</p>`; return; }
  out.innerHTML = `<p class="hint">Revisando ${lineas.length} pick(s)…</p>`;
  const res = [];
  for (const l of lineas) {
    try { const r = await api("checar", { texto: l }); res.push({ l, r }); } catch (e) { res.push({ l, err: e.message }); }
  }
  let bar = 0, jus = 0, car = 0, nada = 0;
  out.innerHTML = res.map(({ l, r, err }) => {
    const o = r && r.ops && r.ops[0];
    if (err || !o) { nada++; return `<div class="mt-pick"><b>${admEsc(l)}</b><small>${err ? admEsc(err) : "No lo encontré en lo que escaneó el bot (o falta el momio)."}</small></div>`; }
    if (o.nivel === "barata") bar++; else if (o.nivel === "justa") jus++; else car++;
    return `<div class="mt-pick ${o.nivel}"><b>${admEsc(l)}</b><span>${admEsc(o.seleccion)} · ${admEsc(o.partido)}</span>
      <small>${o.nivel === "barata" ? "🟢 Tenía valor" : o.nivel === "justa" ? "🟡 Precio justo, sin ventaja" : "🔴 Pagado de menos"} · prob. real ${mtPct(o.prob)} · justo ${aAmericano(o.justa)}</small></div>`;
  }).join("") + (bar + jus + car ? `<div class="mt-veredicto ${bar / (bar + jus + car) >= .5 ? "verde" : "rojo"}"><b class="t">De ${bar + jus + car} picks revisados, ${bar} tenían valor real</b>
      ${car ? `${car} estaban pagados de menos: aunque peguen, a la larga pierden.` : ""}${nada ? ` (${nada} no los pude revisar)` : ""}</div>` : "");
};

// ---- 🎲 Simulador
function mtSimular() {
  const banca = parseFloat($("mt-s-banca").value) || 1000, monto = parseFloat($("mt-s-monto").value) || 50, d = aDecimal($("mt-s-momio").value) || 2.5;
  const ventaja = Number($("mt-s-ventaja").value), n = Number($("mt-s-n").value), p = Math.min(.99, (1 + ventaja) / d), N = 400;
  const caminos = [], finales = []; let quiebras = 0;
  for (let k = 0; k < N; k++) {
    let b = banca; const cam = [b];
    for (let i = 0; i < n; i++) { if (b < monto) { cam.push(b); continue; } b += Math.random() < p ? monto * (d - 1) : -monto; cam.push(b); }
    if (b < monto) quiebras++;
    caminos.push(cam); finales.push(b);
  }
  const pct = (arr, q) => { const s = arr.slice().sort((a, b) => a - b); return s[Math.floor(q * (s.length - 1))]; };
  const bandas = Array.from({ length: n + 1 }, (_, i) => { const col = caminos.map((c) => c[i]); return [pct(col, .1), pct(col, .5), pct(col, .9)]; });
  const mk = mtSvg($("mt-s-svg")), W = 320, H = 170;
  const lo = Math.min(0, ...bandas.map((b) => b[0])), hi = Math.max(banca * 1.2, ...bandas.map((b) => b[2]));
  const x = (i) => i / n * W, y = (v) => H - 6 - (v - lo) / ((hi - lo) || 1) * (H - 12);
  mk("polygon", { points: bandas.map((b, i) => `${x(i)},${y(b[2])}`).concat(bandas.slice().reverse().map((b, j) => `${x(n - j)},${y(b[0])}`)).join(" "), fill: "var(--accent)", "fill-opacity": ".18" });
  caminos.slice(0, 6).forEach((c) => mk("polyline", { points: c.map((v, i) => `${x(i)},${y(v)}`).join(" "), fill: "none", stroke: "var(--fg)", "stroke-opacity": ".22", "stroke-width": 1, "vector-effect": "non-scaling-stroke" }));
  mk("line", { x1: 0, x2: W, y1: y(banca), y2: y(banca), stroke: "var(--muted)", "stroke-dasharray": "3 4", "vector-effect": "non-scaling-stroke" });
  mk("polyline", { points: bandas.map((b, i) => `${x(i)},${y(b[1])}`).join(" "), fill: "none", stroke: "var(--accent)", "stroke-width": 2.8, "vector-effect": "non-scaling-stroke" });
  const t = mk("text", { x: 4, y: y(banca) - 4, "font-size": 9, fill: "var(--muted)" }); t.textContent = "banca inicial";
  const perdieron = finales.filter((f) => f < banca).length / N, med = pct(finales, .5), esperado = banca + n * monto * ventaja;
  $("mt-s-res").innerHTML = `<div class="mt-kpis"><div><b class="${perdieron > .5 ? "neg" : "pos"}">${mtPct(perdieron, 0)}</b><small>terminaron perdiendo</small></div>
      <div><b class="${quiebras ? "neg" : ""}">${mtPct(quiebras / N, 0)}</b><small>se quedaron sin banca</small></div>
      <div><b class="${mtCls(med - banca)}">${fmt(med)}</b><small>banca del apostador típico</small></div>
      <div><b class="${mtCls(esperado - banca)}">${mtSign(n * monto * ventaja)}</b><small>lo que dice la matemática</small></div></div>
    <div class="mt-veredicto ${ventaja < 0 ? "rojo" : ventaja > 0 ? "verde" : "amar"}"><b class="t">${ventaja < 0 ? "Con margen en contra, el tiempo juega para la casa" : ventaja > 0 ? "Con ventaja, el tiempo juega para ti (con altibajos)" : "Sin ventaja, es un volado largo"}</b>
      ${n} apuestas de ${fmt(monto)} a ${aAmericano(d)} con ${ventaja >= 0 ? "+" : ""}${mtPct(ventaja, 0)} de ventaja. Algunos ganan por suerte (las líneas grises), pero el grupo completo termina donde dice la matemática.</div>`;
}
$("mt-s-correr").onclick = mtSimular;
$("mt-s-mios").onclick = () => {
  const c = mtCerradas().filter((b) => b.resultado !== "nula");
  if (!c.length) { $("mt-s-res").innerHTML = `<p class="hint">Todavía no tienes apuestas cerradas para usar tus números.</p>`; return; }
  const montoP = c.reduce((s, b) => s + b.monto, 0) / c.length, dP = Math.exp(c.reduce((s, b) => s + Math.log(b.cuota), 0) / c.length);
  const ev = c.reduce((s, b) => s + b.monto * (mtProb(b).p * b.cuota - 1), 0) / c.reduce((s, b) => s + b.monto, 0);
  $("mt-s-monto").value = Math.round(montoP); $("mt-s-momio").value = soloAmericano(dP);
  $("mt-s-banca").value = Math.round(bancaInicial || 1000);
  const sel = $("mt-s-ventaja"); let op = [...sel.options].find((o) => o.dataset.mio);
  if (!op) { op = document.createElement("option"); op.dataset.mio = "1"; sel.append(op); }
  op.value = ev.toFixed(4); op.textContent = `La tuya (${ev >= 0 ? "+" : ""}${mtPct(ev)})`; sel.value = op.value;
  mtSimular();
};

// ---- 🧠 Hábitos y límites
const MT_LIM = "limites-apuesta";
function mtLimites() { try { return JSON.parse(localStorage.getItem(MT_LIM) || "{}"); } catch (e) { return {}; } }
function avisoLimites(monto) {
  const L = mtLimites(), av = [], hoy = new Date();
  if (L.max && monto > L.max) av.push(`pasa tu máximo por apuesta (${fmt(L.max)})`);
  if (L.dia) { const n = apuestas.filter((b) => new Date(b.creada).toDateString() === hoy.toDateString()).length; if (n >= L.dia) av.push(`ya llevas ${n} apuestas hoy (tu límite: ${L.dia})`); }
  if (L.mes) { const neto = mtCerradas().filter((b) => { const d = new Date(b.cerrada || b.creada); return d.getMonth() === hoy.getMonth() && d.getFullYear() === hoy.getFullYear(); }).reduce((s, b) => s + ganancia(b), 0);
    if (-neto >= L.mes) av.push(`este mes ya perdiste ${fmt(-neto)} (tu límite: ${fmt(L.mes)})`); }
  if (L.hora !== undefined && L.hora !== "") { const h = hoy.getHours(), lim = Number(L.hora); if (lim >= 12 ? (h >= lim || h < 6) : (h >= lim && h < 6)) av.push("es más tarde de la hora que te pusiste"); }
  return av.length ? "⚠️ Ojo: " + av.join("; ") : "";
}
function mtHabitos() {
  const L = mtLimites();
  $("mt-l-max").value = L.max || ""; $("mt-l-dia").value = L.dia || ""; $("mt-l-mes").value = L.mes || ""; $("mt-l-hora").value = L.hora ?? "";
  const todas = apuestas.slice().sort((a, b) => a.creada - b.creada), c = mtCerradas();
  const h = $("mt-hab"); h.innerHTML = "";
  const item = (ico, tit, txt, tipo) => { const d = el("div", "mt-hab " + (tipo || "")); d.innerHTML = `<span class="ico">${ico}</span><b>${tit}</b><small>${txt}</small>`; h.append(d); };
  if (todas.length < 5) { item("📋", "Faltan datos", "Con al menos 5 apuestas registradas te digo cómo apuestas.", ""); return; }
  // persecución: después de perder, ¿sube el monto?
  let trasPerder = [], trasGanar = [];
  const ord = c.slice().sort((a, b) => (a.cerrada || a.creada) - (b.cerrada || b.creada));
  ord.forEach((b) => { const sig = todas.find((x) => x.creada > (b.cerrada || b.creada) && x.creada - (b.cerrada || b.creada) < 864e5);
    if (sig && b.monto) (b.resultado === "pierde" ? trasPerder : b.resultado === "gana" ? trasGanar : []).push(sig.monto / b.monto); });
  const prom = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null), pp = prom(trasPerder), pg = prom(trasGanar);
  if (pp != null && trasPerder.length >= 3) {
    if (pp > 1.3) item("🔥", "Persigues pérdidas", `Después de perder, tu siguiente apuesta es en promedio ${(pp).toFixed(1)}× más grande (${trasPerder.length} veces). Es la forma más rápida de hundir una banca.`, "alerta");
    else item("🧊", "No persigues pérdidas", `Después de perder mantienes tus montos (${pp.toFixed(1)}×). Muy bien.`, "bien");
  }
  // horario
  const noche = todas.filter((b) => { const x = new Date(b.creada).getHours(); return x >= 0 && x < 5; }).length / todas.length;
  if (noche > .15) item("🌙", "Apuestas de madrugada", `${mtPct(noche, 0)} de tus apuestas son entre 12 y 5 am. De noche se decide peor.`, "alerta");
  else item("☀️", "Horario sano", `Casi no apuestas de madrugada (${mtPct(noche, 0)}).`, "bien");
  // parlays
  const parl = todas.filter(mtEsParlay).length / todas.length;
  if (parl > .4) item("🎰", "Muchos parlays", `${mtPct(parl, 0)} de tus apuestas son parlays: ahí la casa cobra margen en cada pierna. Revisa la pestaña 🎰.`, "alerta");
  else item("🎯", "Sobre todo sencillas", `Solo ${mtPct(parl, 0)} son parlays.`, "bien");
  // montos crecientes
  const mesAtras = Date.now() - 30 * 864e5, rec = todas.filter((b) => b.creada >= mesAtras), ant = todas.filter((b) => b.creada < mesAtras);
  const mr = prom(rec.map((b) => b.monto)), ma = prom(ant.map((b) => b.monto));
  if (mr && ma && rec.length >= 3 && ant.length >= 3) {
    if (mr > ma * 1.5) item("📈", "Tus montos van subiendo", `Este mes apuestas en promedio ${fmt(mr)} contra ${fmt(ma)} antes.`, "alerta");
    else item("📏", "Montos estables", `Promedio ${fmt(mr)} este mes (antes ${fmt(ma)}).`, "bien");
  }
  // frecuencia
  const dias = new Set(todas.filter((b) => b.creada >= mesAtras).map((b) => new Date(b.creada).toDateString())).size;
  item(dias > 20 ? "📅" : "🗓️", dias > 20 ? "Apuestas casi diario" : "Frecuencia", `${dias} de los últimos 30 días hiciste al menos una apuesta.`, dias > 20 ? "alerta" : "");
}
$("mt-l-guardar").onclick = () => {
  const n = (v) => (parseFloat(v) > 0 ? parseFloat(v) : undefined);
  const L = { max: n($("mt-l-max").value), dia: n($("mt-l-dia").value), mes: n($("mt-l-mes").value), hora: $("mt-l-hora").value };
  try { localStorage.setItem(MT_LIM, JSON.stringify(L)); $("mt-l-estado").innerHTML = `<div class="mt-veredicto verde"><b class="t">✅ Límites guardados</b>Te aviso al registrar una apuesta que se pase.</div>`; }
  catch (e) { $("mt-l-estado").textContent = "No se pudieron guardar en este navegador."; }
};

// ---------------------------------------------------------------- 🔎 archivo de partidos pasados
const LIGAS_AR = [["", "Todas las ligas"], ["soccer/mex.1", "Liga MX"], ["soccer/eng.1", "Premier"], ["soccer/esp.1", "LaLiga"], ["soccer/ita.1", "Serie A"],
  ["soccer/ger.1", "Bundesliga"], ["soccer/fra.1", "Ligue 1"], ["soccer/uefa.champions", "Champions"], ["soccer/uefa.europa", "Europa League"],
  ["soccer/uefa.europa.conf", "Conference"], ["soccer/ned.1", "Eredivisie"], ["soccer/por.1", "Portugal"], ["soccer/bel.1", "Bélgica"],
  ["soccer/sco.1", "Escocia"], ["soccer/tur.1", "Turquía"], ["soccer/aut.1", "Austria"], ["soccer/gre.1", "Grecia"], ["soccer/sui.1", "Suiza"],
  ["soccer/den.1", "Dinamarca"], ["soccer/cze.1", "Rep. Checa"], ["football/nfl", "🏈 NFL"], ["basketball/nba", "🏀 NBA"], ["baseball/mlb", "⚾ MLB"]];
let arFiltro = "todos", arFilas = [], arTotal = 0, arBusy = false;
$("ar-liga").innerHTML = LIGAS_AR.map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
function arParams(extra) {
  const dias = Number($("ar-per").value);
  return { q: $("ar-q").value.trim(), ruta: $("ar-liga").value, filtro: arFiltro,
    desde: dias ? new Date(Date.now() - dias * 864e5).toISOString() : "", ...extra };
}
function arAnalizar(r) {
  const NOM = { L: r.local, E: "Empate", V: r.visita };
  const tope = (o) => { const e = Object.entries(o).filter(([, v]) => v != null && isFinite(v)); return e.length ? e.sort((a, b) => b[1] - a[1])[0][0] : null; };
  const g = r.dl != null ? { L: +r.dl, E: r.de == null ? null : +r.de, V: +r.dv } : null;
  const x = r.xl != null ? { L: +r.xl, E: r.xe == null ? null : +r.xe, V: +r.xv } : null;
  const pm = r.pm && r.pm.L != null ? { L: +r.pm.L, E: r.pm.E == null ? null : +r.pm.E, V: +r.pm.V } : null;
  const momios = (r.pm && r.pm.momios) || {};
  return { NOM, g, x, pm, momios, fg: g && tope(g), fx: x && tope(x), fp: pm && tope(pm) };
}
function arTarjeta(r) {
  const a = arAnalizar(r), c = el("div", "gh");
  const fecha = new Date(r.fecha).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
  const res = r.res === "E" ? "Empate" : `Ganó ${a.NOM[r.res]}`;
  const gl = Number(r.goles_local), gv = Number(r.goles_visita);
  const fila = (ico, quien, pk, probs, momio) => {
    if (!pk) return "";
    const ok = pk === r.res;
    return `<div class="gh-q ${ok ? "ok" : "no"}"><span>${ico} ${quien} dijo <b>${admEsc(a.NOM[pk])}</b> (${pctx(probs[pk])})</span><span class="gh-v">${ok ? "✓ acertó" : "✗ falló"}</span>
      <small>Al resultado real le daba ${pctx(probs[r.res] || 0)}${momio ? ` · <span class="gh-mo">${momio}</span>` : ""}</small></div>`;
  };
  let pinMomio = "";
  if (a.pm && a.fp) {
    const real = a.momios[a.fp], justo = a.pm[a.fp] > 0 ? 1 / a.pm[a.fp] : null;
    pinMomio = real ? `momio Pinnacle ${aAmericano(real)}` : justo ? `momio justo ${aAmericano(justo)} (sin margen)` : "";
  }
  const nadie = !a.g && !a.x && !a.pm;
  let extras = "";
  const d = r.dd || r.xd || {};
  if (r.deporte === "futbol" && d.marcador) {
    const [ml, mv] = String(d.marcador).split("-").map(Number), over = Number(d.over25), tot = gl + gv;
    const chip = (ok, t) => `<span class="gh-chip ${ok ? "ok" : "no"}">${ok ? "✓" : "✗"} ${t}</span>`;
    extras = `<div class="gh-extras">${chip(ml === gl && mv === gv, `Marcador ${d.marcador}`)}${isFinite(over) ? chip((over >= .5) === (tot >= 3), `${over >= .5 ? "Más" : "Menos"} de 2.5`) : ""}</div>`;
  }
  c.innerHTML = `<div class="gh-cab"><b>${admEsc(r.local)} <span class="num">${gl} – ${gv}</span> ${admEsc(r.visita)}</b><small>${DEP_G[r.deporte] || ""} ${admEsc(r.liga || "")} · ${fecha}</small></div>
    <div class="gh-res">Resultado: <b>${admEsc(res)}</b></div>
    ${a.g ? fila("🔮", r.deporte === "futbol" ? "Gurú" : "Gurú (Elo)", a.fg, a.g) : ""}
    ${a.x ? fila("🧪", "Gurú xG", a.fx, a.x) : ""}
    ${a.pm ? fila("📌", "Pinnacle", a.fp, a.pm, pinMomio) : ""}
    ${nadie ? `<div class="gh-q sin"><span>Sin pronósticos</span><small>Partido guardado del historial (antes de que el Gurú o el bot lo siguieran).</small></div>` : ""}${extras}`;
  return c;
}
function arPintar() {
  const l = $("ar-lista"); l.innerHTML = "";
  if (!arFilas.length) l.append(el("p", "empty", "No encontré partidos con esa búsqueda."));
  arFilas.forEach((r) => l.append(arTarjeta(r)));
  $("ar-n").textContent = arTotal ? `${arTotal} partido(s)` : "";
  $("ar-mas").hidden = arFilas.length >= arTotal;
  $("ar-csv").hidden = !arTotal;
}
async function arBuscar(mas) {
  if (arBusy) return; arBusy = true;
  const btn = $("ar-form").querySelector("button"); btn.disabled = true;
  try {
    const r = await api("archivo", arParams({ n: 40, desde_n: mas ? arFilas.length : 0 }));
    arTotal = r.total || 0;
    arFilas = mas ? arFilas.concat(r.filas || []) : (r.filas || []);
    const s = r.resumen || {}, pc = (a, b) => (b ? `<b>${a}/${b}</b> (${Math.round(a / b * 100)}%)` : "—");
    $("ar-resumen").innerHTML = arTotal ? `<span>🔮 Gurú: ${pc(s.guru, s.con_guru)}</span><span>🧪 xG: ${pc(s.xg, s.con_xg)}</span><span>📌 Pinnacle: ${pc(s.pinn, s.con_pinn)}</span>` : "";
    arPintar();
  } catch (e) { $("ar-lista").innerHTML = ""; $("ar-lista").append(el("p", "empty", "No se pudo buscar: " + e.message)); }
  finally { arBusy = false; btn.disabled = false; }
}
$("ar-form").addEventListener("submit", (e) => { e.preventDefault(); arBuscar(false); });
$("ar-mas").onclick = () => arBuscar(true);
document.querySelectorAll("#ar-filtro [data-a]").forEach((b) => b.onclick = () => {
  arFiltro = b.dataset.a;
  document.querySelectorAll("#ar-filtro [data-a]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  arBuscar(false);
});
$("ar-csv").onclick = async () => {
  const b = $("ar-csv"); b.disabled = true; b.textContent = "Preparando…";
  try {
    const r = await api("archivo", arParams({ n: 2000, exportar: true }));
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`, p = (v) => (v == null ? "" : (Number(v) * 100).toFixed(1));
    const filas = [["fecha", "liga", "local", "visita", "goles_local", "goles_visita", "ganador", "guru_dijo", "guru_%", "guru_acerto",
      "xg_dijo", "xg_%", "xg_acerto", "pinnacle_dijo", "pinnacle_%", "pinnacle_momio_real", "pinnacle_momio_justo", "pinnacle_acerto", "guru_marcador", "guru_mas_de_2.5_%"]];
    (r.filas || []).forEach((x) => {
      const a = arAnalizar(x), gan = a.NOM[x.res], d = x.dd || x.xd || {};
      filas.push([new Date(x.fecha).toISOString().slice(0, 16).replace("T", " "), x.liga, x.local, x.visita, x.goles_local, x.goles_visita, gan,
        a.fg ? a.NOM[a.fg] : "", a.fg ? p(a.g[a.fg]) : "", a.fg ? (a.fg === x.res ? "sí" : "no") : "",
        a.fx ? a.NOM[a.fx] : "", a.fx ? p(a.x[a.fx]) : "", a.fx ? (a.fx === x.res ? "sí" : "no") : "",
        a.fp ? a.NOM[a.fp] : "", a.fp ? p(a.pm[a.fp]) : "", a.fp && a.momios[a.fp] ? aAmericano(a.momios[a.fp]) : "",
        a.fp && a.pm[a.fp] > 0 ? aAmericano(1 / a.pm[a.fp]) : "", a.fp ? (a.fp === x.res ? "sí" : "no") : "",
        d.marcador || "", d.over25 != null ? p(d.over25) : ""]);
    });
    const blob = new Blob(["﻿" + filas.map((f) => f.map(q).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const u = URL.createObjectURL(blob), aEl = document.createElement("a");
    aEl.href = u; aEl.download = `partidos-${new Date().toISOString().slice(0, 10)}.csv`; document.body.append(aEl); aEl.click(); aEl.remove();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
  } catch (e) { estado("No se pudo descargar: " + e.message); }
  finally { b.disabled = false; b.textContent = "⬇️ Descargar (Excel/CSV)"; }
};

document.querySelectorAll("#duelo-modelo [data-dm]").forEach(b => b.addEventListener("click", () => {
  dueloModelo = b.dataset.dm;
  document.querySelectorAll("#duelo-modelo [data-dm]").forEach(x => x.setAttribute("aria-selected", String(x === b)));
  if (guruDatos) pintarDuelo();
}));
document.querySelectorAll("[data-ir2]").forEach(a => a.addEventListener("click", (e) => { e.preventDefault(); irA(a.dataset.ir2); }));
document.querySelectorAll("[data-g]").forEach(b => b.addEventListener("click", () => {
  guruFiltro = b.dataset.g;
  document.querySelectorAll("[data-g]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  if (guruDatos) pintarGuru();
}));

// ---------------------------------------------------------------- ¿Vas bien o es suerte? + CLV + aviso de racha
function pintarSuerte() {
  const bot = apuestas.filter(b => b.cartera === "bot" && b.resultado !== "pendiente" && b.prob).sort((a, b) => (a.cerrada || a.creada) - (b.cerrada || b.creada));
  // CLV
  const conClv = apuestas.filter(b => b.cartera === "bot" && b.clv != null);
  const k = $("clv-kpis"); k.innerHTML = "";
  const kp = (val, cls, txt) => { const d = el("div"); d.append(el("b", cls, val), el("small", "", txt)); k.append(d); };
  if (conClv.length) {
    const prom = conClv.reduce((s, b) => s + b.clv, 0) / conClv.length, ganas = conClv.filter(b => b.clv > 0).length;
    kp(`${prom > 0 ? "+" : ""}${(prom * 100).toFixed(1)}%`, prom > 0 ? "pos" : "neg", "CLV promedio (ventaja contra el cierre)");
    kp(`${Math.round(ganas / conClv.length * 100)}%`, ganas / conClv.length >= .5 ? "pos" : "neg", "le ganaste al cierre");
    kp(String(conClv.length), "", "apuestas medidas");
  } else kp("—", "", "El CLV aparece cuando empiecen tus apuestas del bot (se mide contra el último escaneo antes del partido).");
  // gráfica
  const svg = $("suerte"); svg.innerHTML = "";
  if (bot.length < 2) { $("suerte-txt").textContent = "Con al menos 2 apuestas del bot cerradas (con % del bot) aparece la gráfica."; return; }
  let r = 0, e = 0, v = 0; const pts = [{ r: 0, e: 0, s: 0 }];
  bot.forEach(b => { r += ganancia(b); e += b.monto * (b.prob * b.cuota - 1); v += b.monto * b.monto * b.cuota * b.cuota * b.prob * (1 - b.prob); pts.push({ r, e, s: Math.sqrt(v) }); });
  const W = 320, H = 150, lo = Math.min(...pts.map(p => Math.min(p.r, p.e - 1.96 * p.s))), hi = Math.max(...pts.map(p => Math.max(p.r, p.e + 1.96 * p.s)));
  const x = i => i / (pts.length - 1) * W, y = val => H - 6 - (val - lo) / ((hi - lo) || 1) * (H - 12);
  const ns = "http://www.w3.org/2000/svg", mk = (t, at) => { const n = document.createElementNS(ns, t); for (const a in at) n.setAttribute(a, at[a]); svg.append(n); return n; };
  mk("polygon", { points: pts.map((p, i) => `${x(i)},${y(p.e + 1.96 * p.s)}`).concat(pts.slice().reverse().map((p, j) => `${x(pts.length - 1 - j)},${y(p.e - 1.96 * p.s)}`)).join(" "),
    fill: "var(--accent)", "fill-opacity": ".15" });
  mk("line", { x1: 0, x2: W, y1: y(0), y2: y(0), stroke: "var(--line)", "stroke-dasharray": "2 3" });
  mk("polyline", { points: pts.map((p, i) => `${x(i)},${y(p.e)}`).join(" "), fill: "none", stroke: "var(--muted)", "stroke-width": 1.6, "stroke-dasharray": "5 4" });
  const linea = mk("polyline", { points: pts.map((p, i) => `${x(i)},${y(p.r)}`).join(" "), fill: "none", stroke: "var(--accent)", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
  try { const L = linea.getTotalLength(); linea.style.strokeDasharray = L; linea.style.strokeDashoffset = L; linea.getBoundingClientRect(); linea.style.transition = "stroke-dashoffset 1.1s ease"; linea.style.strokeDashoffset = 0; } catch (err) {}
  const u = pts[pts.length - 1];
  mk("circle", { cx: x(pts.length - 1), cy: y(u.r), r: 4, fill: "var(--accent)" });
  const z = u.s ? (u.r - u.e) / u.s : 0;
  $("suerte-txt").textContent = `${bot.length} apuestas: ganaste ${sign(u.r)} y lo esperado era ${sign(u.e)}. ` +
    (Math.abs(z) <= 1.96 ? "Estás dentro de la franja: la diferencia es suerte normal; sigue el método." :
     z > 0 ? "Vas por arriba de la franja: estás teniendo buena suerte, no subas los montos por eso." :
     "Vas por debajo de la franja: es más que mala suerte. Revisa que tomes momios iguales o mejores que el mínimo.");
}
function avisoRacha() {
  const bot = apuestas.filter(b => b.cartera === "bot" && b.resultado !== "pendiente").sort((a, b) => (b.cerrada || b.creada) - (a.cerrada || a.creada));
  let n = 0; for (const b of bot) { if (b.resultado === "pierde") n++; else if (b.resultado === "gana") break; }
  if (n < 3) return;
  const llave = "racha-" + n + "-" + (bot[0] && bot[0].id);
  try { if (localStorage.getItem(llave)) return; } catch (e) {}
  $("toast-txt").textContent = `🧊 Vas ${n} perdidas seguidas. Con apuestas de valor es normal tener rachas así. No subas el monto para recuperar: sigue con lo que sugiere el bot.`;
  $("toast").hidden = false;
  $("toast-x").onclick = () => { $("toast").hidden = true; try { localStorage.setItem(llave, "1"); } catch (e) {} };
}
// ---- animales (dibujos SVG propios, estilo chibi) con la playera del equipo favorito
const ESPECIES = { gato: "🐱 Gato", perro: "🐶 Perro", lagarto: "🦎 Lagarto", tigre: "🐯 Tigre", pinguino: "🐧 Pingüino", jirafa: "🦒 Jirafa" };
// dónde va cada accesorio según el animal (x %, y %, tamaño rem)
const POS_ESPECIE = { jirafa: { cabeza: [50, 8, 2.3] } };
function posAcc(especie, tipo) {
  const base = { cabeza: [50, 16, 2.5], ojos: [50, 44, 2.8], cuello: [50, 63, 1.8], mano: [81, 75, 1.9], pies: [50, 95, 1.6] };
  return (POS_ESPECIE[especie] || {})[tipo] || base[tipo];
}
// ---- playeras reales: patrón y colores de los equipos más conocidos (si no está, usa los colores de ESPN)
// patrón: liso, rayas, aros, mitad, banda, franja, centro, mangas, rayitas
const KITS = [
  [/\bamerica\b/, "liso", "#ffe11a", "#0a2a66"], [/guadalajara|chivas/, "rayas", "#d50032", "#ffffff", "#0a2a66"],
  [/cruz azul/, "liso", "#0047ab", "#ffffff"], [/pumas|unam/, "liso", "#ffffff", "#0b2550", "#0b2550"],
  [/tigres/, "liso", "#fdb913", "#0d3d84"], [/monterrey|rayados/, "rayas", "#0a2a66", "#ffffff", "#ffffff"],
  [/toluca/, "liso", "#d50032", "#ffffff"], [/santos/, "mitad", "#00843d", "#ffffff", "#0a2a66"],
  [/atlas/, "mitad", "#d50032", "#111111", "#ffffff"], [/pachuca/, "mitad", "#0a2a66", "#ffffff", "#ffffff"],
  [/\bleon\b/, "liso", "#00703c", "#ffffff"], [/necaxa/, "rayas", "#d50032", "#ffffff", "#111111"],
  [/puebla/, "banda", "#ffffff", "#0a2a66", "#0a2a66"], [/queretaro/, "rayas", "#0a2a66", "#111111", "#ffffff"],
  [/tijuana|xolos/, "rayas", "#d50032", "#111111", "#ffffff"], [/san luis/, "rayas", "#d50032", "#ffffff", "#0a2a66"],
  [/mazatlan/, "liso", "#5b2c83", "#ffffff"], [/juarez/, "liso", "#111111", "#7ac143"],
  [/barcelona/, "rayas", "#a50044", "#004d98", "#ffd200"], [/real madrid/, "liso", "#ffffff", "#c9a227", "#c9a227"],
  [/atletico madrid|atletico de madrid|atl[eé]tico$/, "rayas", "#cb3524", "#ffffff", "#272e61"], [/juventus/, "rayas", "#111111", "#ffffff", "#c9a227"],
  [/\binter\b(?! miami)|internazionale/, "rayas", "#0068a8", "#111111", "#c9a227"], [/\bmilan\b/, "rayas", "#fb090b", "#111111", "#ffffff"],
  [/celtic/, "aros", "#018749", "#ffffff", "#111111"], [/boca juniors/, "franja", "#003a70", "#f3b229", "#f3b229"],
  [/river plate/, "banda", "#ffffff", "#e2001a", "#111111"], [/paris|psg/, "centro", "#004170", "#da291c", "#ffffff"],
  [/ajax/, "centro", "#ffffff", "#d2122e", "#111111"], [/newcastle/, "rayas", "#111111", "#ffffff", "#c9a227"],
  [/arsenal/, "mangas", "#ef0107", "#ffffff", "#ffffff"], [/bayern/, "liso", "#dc052d", "#ffffff"],
  [/dortmund/, "liso", "#fde100", "#111111"], [/liverpool/, "liso", "#c8102e", "#ffffff"],
  [/manchester city|man city/, "liso", "#6cabdd", "#ffffff", "#1c2c5b"], [/manchester united|man united|man utd/, "liso", "#da291c", "#ffffff"],
  [/chelsea/, "liso", "#034694", "#ffffff"], [/tottenham/, "liso", "#ffffff", "#132257", "#132257"],
  [/sporting/, "aros", "#008057", "#ffffff", "#111111"], [/flamengo/, "aros", "#c3281e", "#111111", "#ffffff"],
  [/napoli/, "liso", "#12a0d7", "#ffffff"], [/\broma\b/, "liso", "#8e1f2f", "#f0bc42", "#f0bc42"],
  [/benfica/, "liso", "#e83030", "#ffffff"], [/porto/, "rayas", "#003893", "#ffffff", "#ffffff"],
  [/athletic/, "rayas", "#ee2523", "#ffffff", "#111111"], [/sevilla/, "liso", "#ffffff", "#d50032", "#d50032"],
  [/betis/, "rayas", "#0bb363", "#ffffff", "#111111"], [/lazio/, "liso", "#87d8f7", "#ffffff", "#0a2a66"],
  [/psv/, "rayas", "#ed1c24", "#ffffff", "#111111"], [/marseille|marsella/, "liso", "#ffffff", "#2faee0", "#2faee0"],
  [/aston villa/, "mangas", "#670e36", "#95bfe5", "#ffffff"], [/west ham/, "mangas", "#7a263a", "#1bb1e7", "#ffffff"],
  [/crystal palace/, "rayas", "#1b458f", "#c4122e", "#ffffff"], [/brentford/, "rayas", "#e30613", "#ffffff", "#111111"],
  [/inter miami/, "liso", "#f7b5cd", "#231f20", "#231f20"], [/galaxy/, "banda", "#ffffff", "#00245d", "#00245d"],
  [/yankees/, "rayitas", "#ffffff", "#0c2340", "#0c2340"],
];
function kitMascota(fav) {
  fav = fav === undefined ? (typeof perfil !== "undefined" && perfil && perfil.equipo_fav) : fav;
  if (!fav) return null;
  const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : null);
  const ruta = fav.ruta || "";
  const deporte = /nfl|football/.test(ruta) ? "nfl" : /basketball|nba/.test(ruta) ? "nba" : /baseball|mlb/.test(ruta) ? "mlb" : "futbol";
  const n = String(fav.nombre || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const k = deporte === "futbol" || deporte === "mlb" ? KITS.find(([re]) => re.test(n)) : null;
  let c1 = hex(fav.color) || "#c0392b", c2 = hex(fav.color2) || "#ffffff";
  if (c2.toLowerCase() === c1.toLowerCase()) c2 = "#ffffff";
  if (k) return { patron: k[1], c1: k[2], c2: k[3], num: k[4] || k[3], deporte, logo: fav.logo || "" };
  return { patron: deporte === "mlb" ? "liso" : "liso", c1, c2, num: c2, deporte, logo: fav.logo || "" };
}
function mezclaHex(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
function animalSVG(especie, estado, c1, c2, kit) {
  if (kit === undefined) kit = kitMascota();
  const PAL = {   // piel, oscuro, claro, contorno
    gato: ["#ffb46b", "#e8893a", "#fff3e2", "#8a4a1c"], perro: ["#e3b07a", "#a86a3c", "#fff1df", "#6b4122"],
    lagarto: ["#8fd468", "#4f9e35", "#e6f8c9", "#2f6420"], tigre: ["#ffa04a", "#3a2416", "#fff4e4", "#7a3b12"],
    pinguino: ["#3b5068", "#25323f", "#ffffff", "#141b22"], jirafa: ["#ffd166", "#c27a2c", "#fff0c7", "#85511a"],
  };
  if (!PAL[especie]) especie = "perro";
  const [piel, osc, claro, L] = PAL[especie];
  const u = Math.random().toString(36).slice(2, 8);
  const flaco = estado === "huesos", tx = flaco ? .8 : 1;
  const S = `stroke="${L}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"`;
  const hx = 100, hy = 84, hrx = 55, hry = 47;     // cabeza grande
  const by = 150, brx = 39 * tx, bry = 31;         // cuerpo chiquito
  const K = kit || { patron: "liso", c1: c1 || "#c0392b", c2: c2 || "#ffffff", num: c2 || "#ffffff", deporte: "futbol", logo: "" };
  const ch = K.c1, c2b = K.c2;
  let h = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" aria-label="Tu ${ESPECIES[especie]} (${estado})">
  <defs><radialGradient id="g${u}" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="${mezclaHex(piel, "#ffffff", .38)}"/><stop offset=".55" stop-color="${piel}"/><stop offset="1" stop-color="${mezclaHex(piel, "#000000", .14)}"/></radialGradient>
  <linearGradient id="j${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mezclaHex(ch, "#ffffff", .18)}"/><stop offset="1" stop-color="${mezclaHex(ch, "#000000", .18)}"/></linearGradient>
  <clipPath id="c${u}"><ellipse cx="100" cy="${by}" rx="${brx}" ry="${bry}"/></clipPath></defs>`;
  const G = `url(#g${u})`;
  h += `<ellipse cx="100" cy="190" rx="${50 * tx}" ry="6.5" fill="rgba(0,0,0,.2)"/>`;
  // ---- cola (detrás)
  const cola = (d, w = 11) => `<path d="${d}" stroke="${L}" stroke-width="${w + 7}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${piel}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  if (especie === "gato" || especie === "tigre") {
    h += `<g>${cola("M128 170 C 162 168, 170 138, 156 120 C 148 110, 136 118, 144 126")}` +
      (especie === "tigre" ? `<path d="M160 150 l9 2 M163 134 l9 -2" stroke="${osc}" stroke-width="4" stroke-linecap="round"/>` : "") +
      (estado === "feliz" ? `<animateTransform attributeName="transform" type="rotate" values="0 130 170;6 130 170;0 130 170" dur="1.8s" repeatCount="indefinite"/>` : "") + `</g>`;
  }
  if (especie === "perro") h += `<g>${cola("M132 160 C 150 152, 156 138, 152 124", 12)}` +
    (estado === "feliz" ? `<animateTransform attributeName="transform" type="rotate" values="-14 134 162;14 134 162;-14 134 162" dur=".45s" repeatCount="indefinite"/>` : "") + `</g>`;
  if (especie === "lagarto") h += cola("M128 172 C 170 186, 194 164, 182 142 C 176 132, 164 138, 170 146", 15);
  if (especie === "jirafa") h += cola("M134 160 C 150 162, 156 172, 152 180", 5) + `<ellipse cx="152" cy="183" rx="6" ry="7" fill="${osc}" ${S}/>`;
  // ---- patitas
  const pata = especie === "pinguino" ? "#ffa630" : especie === "jirafa" ? osc : piel;
  [100 - 19 * tx, 100 + 19 * tx].forEach((x) => {
    h += `<ellipse cx="${x}" cy="181" rx="14" ry="9" fill="${pata}" ${S}/>`;
    if (especie !== "pinguino" && especie !== "jirafa") h += `<circle cx="${x - 5}" cy="179" r="2.2" fill="${mezclaHex(pata, "#000000", .2)}" opacity=".5"/><circle cx="${x}" cy="177.5" r="2.2" fill="${mezclaHex(pata, "#000000", .2)}" opacity=".5"/><circle cx="${x + 5}" cy="179" r="2.2" fill="${mezclaHex(pata, "#000000", .2)}" opacity=".5"/>`;
  });
  // ---- cuerpo + playera
  h += `<ellipse cx="100" cy="${by}" rx="${brx}" ry="${bry}" fill="${G}" ${S}/>`;
  // patrón de la playera
  let pat = "";
  const Y0 = by - 34, Y1 = by + 34;
  if (K.patron === "rayas") for (let x = 100 - 4.5 - 18 * 4; x < 160; x += 18) pat += `<rect x="${x}" y="${Y0}" width="9" height="70" fill="${c2b}"/>`;
  if (K.patron === "rayitas") for (let x = 100 - 42; x < 150; x += 6) pat += `<rect x="${x}" y="${Y0}" width="1.3" height="70" fill="${c2b}" opacity=".8"/>`;
  if (K.patron === "aros") for (let y = by - 22; y < Y1; y += 15) pat += `<rect x="40" y="${y}" width="120" height="7.5" fill="${c2b}"/>`;
  if (K.patron === "mitad") pat += `<rect x="100" y="${Y0}" width="60" height="70" fill="${c2b}"/>`;
  if (K.patron === "banda") pat += `<polygon points="${100 - brx * .75},${Y0} ${100 - brx * .75 + 15},${Y0} ${100 + brx + 6},${Y1} ${100 + brx - 9},${Y1}" fill="${c2b}"/>`;
  if (K.patron === "franja") pat += `<rect x="40" y="${by - 6}" width="120" height="12" fill="${c2b}"/>`;
  if (K.patron === "centro") pat += `<rect x="91" y="${Y0}" width="18" height="70" fill="${c2b}"/>` + (K.c2 !== "#ffffff" && K.c1 !== "#ffffff" ? `<rect x="89" y="${Y0}" width="2" height="70" fill="#fff"/><rect x="109" y="${Y0}" width="2" height="70" fill="#fff"/>` : "");
  const trim = K.patron === "liso" || K.patron === "mangas" ? c2b : K.num;
  const futbol = K.deporte === "futbol";
  const ex0 = futbol ? 113 : 114, ey0 = by - 9;
  const escudo = K.logo ? `<circle cx="${ex0}" cy="${ey0}" r="10" fill="#fff" opacity=".9" stroke="${mezclaHex(ch, "#000000", .3)}" stroke-width="1"/><image href="${String(K.logo).replace(/"/g, "")}" x="${ex0 - 8.5}" y="${ey0 - 8.5}" width="17" height="17" preserveAspectRatio="xMidYMid meet"/>` : "";
  const numTxt = (x, y, size) => `<text x="${x}" y="${y}" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800" font-size="${size}" fill="${K.num}" stroke="${mezclaHex(ch, "#000000", .45)}" stroke-width="${K.patron === "liso" ? 0 : 2.2}" paint-order="stroke" text-anchor="middle">10</text>`;
  let cuello = "", extra = "";
  if (K.deporte === "nba") cuello = `<path d="M84 ${by - 33} Q 100 ${by - 10} 116 ${by - 33}" fill="${piel}" stroke="${trim}" stroke-width="4"/>`;
  else if (K.deporte === "nfl") cuello = `<path d="M88 ${by - 32} Q 100 ${by - 20} 112 ${by - 32}" fill="${piel}" stroke="${trim}" stroke-width="4"/>`;
  else if (K.deporte === "mlb") { cuello = `<path d="M86 ${by - 30} L100 ${by - 16} L114 ${by - 30}" fill="${piel}" stroke="${trim}" stroke-width="3.5" stroke-linejoin="round"/>`;
    extra = `<path d="M100 ${by - 16} V ${by + 34}" stroke="${trim}" stroke-width="2"/>` + [by - 8, by + 4, by + 16].map((y) => `<circle cx="103.5" cy="${y}" r="1.5" fill="${trim}"/>`).join(""); }
  else cuello = `<path d="M86 ${by - 30} L100 ${by - 16} L114 ${by - 30}" fill="${piel}" stroke="${trim}" stroke-width="4" stroke-linejoin="round"/>`;
  let pecho;
  if (futbol) pecho = escudo || numTxt(100, by + 6, 17);
  else if (K.deporte === "mlb") pecho = escudo + numTxt(88, by + 10, 13);
  else pecho = numTxt(100, by + 12, K.deporte === "nba" ? 24 : 26);
  h += `<g clip-path="url(#c${u})"><rect x="40" y="${by - 34}" width="120" height="70" fill="url(#j${u})"/>${pat}
    ${K.deporte === "nfl" ? `<rect x="40" y="${by + 22}" width="120" height="4" fill="${trim}"/>` : ""}
    ${cuello}${extra}${pecho}</g>
    <ellipse cx="100" cy="${by}" rx="${brx}" ry="${bry}" fill="none" ${S}/>`;
  // ---- bracitos con manga
  const mangaC = K.patron === "mangas" ? c2b : K.patron === "aros" ? c2b : ch;
  [-1, 1].forEach((s) => {
    const ax = 100 + s * (brx - 2), ay = by - 2;
    h += `<g transform="rotate(${s * -24} ${ax} ${ay})"><ellipse cx="${ax}" cy="${ay + 6}" rx="${especie === "pinguino" ? 9 : 10}" ry="${especie === "pinguino" ? 19 : 15}" fill="${G}" ${S}/>` +
      (especie !== "pinguino" && K.deporte !== "nba" ? `<path d="M${ax - 10.5} ${ay - 2} Q ${ax} ${ay + 5} ${ax + 10.5} ${ay - 2} L ${ax + 9} ${ay - 9} Q ${ax} ${ay - 13} ${ax - 9} ${ay - 9} Z" fill="${mangaC}" ${S}/>` +
        (K.deporte === "nfl" ? `<path d="M${ax - 9} ${ay - 5} Q ${ax} ${ay - 1} ${ax + 9} ${ay - 5}" stroke="${trim}" stroke-width="2.4" fill="none"/>` : `<path d="M${ax - 10} ${ay - 2} Q ${ax} ${ay + 4.5} ${ax + 10} ${ay - 2}" stroke="${trim}" stroke-width="2" fill="none"/>`) : "") + `</g>`;
  });
  // ---- cosas detrás de la cabeza
  if (especie === "gato" || especie === "tigre") [-1, 1].forEach((s) => {
    const x = 100 + s * 34;
    h += `<path d="M${x - s * 16} ${hy - 30} Q ${x + s * 4} ${hy - 72} ${x + s * 18} ${hy - 22} Z" fill="${especie === "tigre" ? piel : piel}" ${S}/>
      <path d="M${x - s * 7} ${hy - 32} Q ${x + s * 4} ${hy - 58} ${x + s * 11} ${hy - 28} Z" fill="${especie === "tigre" ? osc : "#ffb3c1"}" opacity="${especie === "tigre" ? .85 : 1}"/>`;
  });
  if (especie === "jirafa") {
    [-1, 1].forEach((s) => {
      h += `<path d="M${100 + s * 17} ${hy - 40} L ${100 + s * 20} ${hy - 62}" stroke="${L}" stroke-width="11" stroke-linecap="round"/><path d="M${100 + s * 17} ${hy - 40} L ${100 + s * 20} ${hy - 62}" stroke="${piel}" stroke-width="5" stroke-linecap="round"/>
        <circle cx="${100 + s * 20}" cy="${hy - 66}" r="7.5" fill="${osc}" ${S}/>
        <ellipse cx="${100 + s * 58}" cy="${hy - 18}" rx="16" ry="8" fill="${G}" ${S} transform="rotate(${s * 28} ${100 + s * 58} ${hy - 18})"/>
        <ellipse cx="${100 + s * 58}" cy="${hy - 18}" rx="8" ry="3.5" fill="#ffb3c1" transform="rotate(${s * 28} ${100 + s * 58} ${hy - 18})"/>`;
    });
  }
  if (especie === "lagarto") [-30, -10, 10, 30].forEach((dx, i) => {
    h += `<ellipse cx="${100 + dx}" cy="${hy - 44 + Math.abs(dx) * .18}" rx="8" ry="11" fill="${osc}" ${S}/>`;
  });
  if (especie === "pinguino") h += `<path d="M96 ${hy - 44} Q 92 ${hy - 62} 82 ${hy - 60} M100 ${hy - 46} Q 102 ${hy - 66} 110 ${hy - 64}" stroke="${L}" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M96 ${hy - 44} Q 92 ${hy - 62} 82 ${hy - 60} M100 ${hy - 46} Q 102 ${hy - 66} 110 ${hy - 64}" stroke="${piel}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  // ---- cabeza
  h += `<ellipse cx="${hx}" cy="${hy}" rx="${hrx}" ry="${hry}" fill="${G}" ${S}/>`;
  // brillo suave
  h += `<ellipse cx="${hx - 22}" cy="${hy - 28}" rx="16" ry="8" fill="#fff" opacity=".22" transform="rotate(-20 ${hx - 22} ${hy - 28})"/>`;
  // ---- marcas de la cara
  if (especie === "pinguino") h += `<path d="M100 ${hy - 14} C 90 ${hy - 34}, 56 ${hy - 26}, 58 ${hy + 4} C 60 ${hy + 32}, 84 ${hy + 42}, 100 ${hy + 42} C 116 ${hy + 42}, 140 ${hy + 32}, 142 ${hy + 4} C 144 ${hy - 26}, 110 ${hy - 34}, 100 ${hy - 14} Z" fill="${claro}"/>`;
  if (especie === "tigre") h += `<path d="M100 ${hy - 46} l0 13 M88 ${hy - 44} l3 11 M112 ${hy - 44} l-3 11" stroke="${osc}" stroke-width="5" stroke-linecap="round"/>
    <path d="M${hx - hrx + 1} ${hy - 6} l13 3 M${hx - hrx + 3} ${hy + 8} l12 -1 M${hx + hrx - 1} ${hy - 6} l-13 3 M${hx + hrx - 3} ${hy + 8} l-12 -1" stroke="${osc}" stroke-width="5" stroke-linecap="round"/>`;
  if (especie === "gato") h += `<path d="M92 ${hy - 45} l3 10 M100 ${hy - 47} l0 11 M108 ${hy - 45} l-3 10" stroke="${osc}" stroke-width="4" stroke-linecap="round"/>`;
  if (especie === "perro") h += `<ellipse cx="${hx + 22}" cy="${hy - 2}" rx="17" ry="15" fill="${osc}" opacity=".55"/>`;
  if (especie === "jirafa") [[76, hy - 26, 9, 7], [124, hy - 28, 8, 6], [100, hy - 38, 6, 4.5], [64, hy + 2, 5, 4], [136, hy, 5, 4]].forEach(([x, y, rx, ry]) => h += `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${osc}" opacity=".8"/>`);
  if (especie === "lagarto") [[72, hy - 22, 4], [128, hy - 24, 3.5], [100, hy - 32, 3]].forEach(([x, y, r]) => h += `<circle cx="${x}" cy="${y}" r="${r}" fill="${osc}" opacity=".55"/>`);
  // hocico claro
  if (["gato", "tigre", "perro"].includes(especie)) h += `<ellipse cx="100" cy="${hy + 22}" rx="22" ry="15" fill="${claro}"/>`;
  if (especie === "jirafa") h += `<ellipse cx="100" cy="${hy + 24}" rx="30" ry="17" fill="${claro}" ${S}/>`;
  if (especie === "lagarto") h += `<ellipse cx="100" cy="${hy + 24}" rx="30" ry="14" fill="${claro}" opacity=".9"/>`;
  // ---- ojos grandes con brillo (parpadean)
  const ex = 22, ey = especie === "jirafa" ? hy - 2 : hy + 2, erx = 9.5, ery = 11.5;
  const parpado = especie === "pinguino" ? claro : mezclaHex(piel, "#ffffff", .1);
  [100 - ex, 100 + ex].forEach((x, i) => {
    if (estado === "feliz") {
      h += `<ellipse cx="${x}" cy="${ey}" rx="${erx}" ry="${ery}" fill="#2a1a12"><animate attributeName="ry" values="${ery};${ery};1.2;${ery}" keyTimes="0;.92;.96;1" dur="4.2s" repeatCount="indefinite"/></ellipse>
        <g><circle cx="${x + 3.2}" cy="${ey - 4.5}" r="3.8" fill="#fff"/><circle cx="${x - 3.2}" cy="${ey + 4.5}" r="1.8" fill="#fff"/>
        <animate attributeName="opacity" values="1;1;0;1" keyTimes="0;.92;.94;1" dur="4.2s" repeatCount="indefinite"/></g>`;
    } else if (estado === "hambre") {
      h += `<ellipse cx="${x}" cy="${ey + 2}" rx="${erx}" ry="${ery - 2}" fill="#2a1a12"/><circle cx="${x + 3}" cy="${ey + 3}" r="2.6" fill="#fff"/>
        <path d="M${x - 11} ${ey + 1} A 11 10 0 0 1 ${x + 11} ${ey + 1} Z" fill="${parpado}"/><path d="M${x - 11} ${ey + 1} L ${x + 11} ${ey + 1}" stroke="${L}" stroke-width="2.6" stroke-linecap="round"/>`;
    } else {
      h += `<ellipse cx="${x}" cy="${ey}" rx="${erx}" ry="${ery}" fill="#2a1a12"/><circle cx="${x + 3}" cy="${ey - 4}" r="3.6" fill="#fff"/><circle cx="${x - 3}" cy="${ey + 4}" r="1.8" fill="#fff"/>
        <path d="M${x - 10} ${ey - 17} L ${x + 8} ${ey - 21}" transform="${i ? "scale(-1,1) translate(-200,0)" : ""}" stroke="${L}" stroke-width="3" stroke-linecap="round"/>
        <path d="M${x + (i ? 4 : -4)} ${ey + 11} q -4 9 0 13 q 4 -4 0 -13 Z" fill="#7cc8ff" stroke="#3a8fd0" stroke-width="1.2"><animate attributeName="opacity" values="1;.4;1" dur="1.6s" repeatCount="indefinite"/></path>`;
    }
  });
  // cachetes
  h += `<ellipse cx="${100 - 37}" cy="${ey + 17}" rx="8.5" ry="5" fill="#ff7f9a" opacity="${estado === "huesos" ? .25 : .55}"/><ellipse cx="${100 + 37}" cy="${ey + 17}" rx="8.5" ry="5" fill="#ff7f9a" opacity="${estado === "huesos" ? .25 : .55}"/>`;
  // ---- nariz / pico
  const ny = hy + 16;
  if (especie === "gato" || especie === "tigre") h += `<path d="M95 ${ny - 2} Q 100 ${ny - 4} 105 ${ny - 2} Q 103 ${ny + 3} 100 ${ny + 4} Q 97 ${ny + 3} 95 ${ny - 2} Z" fill="#ff8fa3" stroke="${L}" stroke-width="1.5"/>`;
  if (especie === "perro") h += `<ellipse cx="100" cy="${ny}" rx="7.5" ry="5.5" fill="#2a1a12"/><ellipse cx="102" cy="${ny - 2}" rx="2.5" ry="1.5" fill="#fff" opacity=".7"/>`;
  if (especie === "jirafa") h += `<ellipse cx="91" cy="${ny + 6}" rx="2.6" ry="3.4" fill="${L}"/><ellipse cx="109" cy="${ny + 6}" rx="2.6" ry="3.4" fill="${L}"/>`;
  if (especie === "lagarto") h += `<circle cx="93" cy="${ny + 2}" r="2" fill="${L}"/><circle cx="107" cy="${ny + 2}" r="2" fill="${L}"/>`;
  if (especie === "pinguino") h += `<path d="M90 ${ny - 2} Q 100 ${ny - 7} 110 ${ny - 2} Q 104 ${ny + 8} 100 ${ny + 9} Q 96 ${ny + 8} 90 ${ny - 2} Z" fill="#ffa630" stroke="${L}" stroke-width="2" stroke-linejoin="round"/>`;
  // ---- boca
  const my = especie === "pinguino" ? ny + 16 : especie === "jirafa" ? ny + 15 : ny + 8;
  const B = `stroke="${L}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  if (estado === "feliz") {
    if (["gato", "tigre", "perro"].includes(especie)) h += (especie === "perro" ? `<path d="M95 ${my + 2} Q 100 ${my + 16} 105 ${my + 2} Z" fill="#ff7088" stroke="${L}" stroke-width="2"/>` : "") +
      `<path d="M90 ${my - 1} Q 95 ${my + 6} 100 ${my} Q 105 ${my + 6} 110 ${my - 1}" ${B}/>`;
    else if (especie === "pinguino") h += `<path d="M95 ${my} Q 100 ${my + 4} 105 ${my}" ${B}/>`;
    else h += `<path d="M${especie === "lagarto" ? 84 : 90} ${my - 2} Q 100 ${my + 9} ${especie === "lagarto" ? 116 : 110} ${my - 2}" ${B}/>` +
      (especie === "lagarto" ? `<path d="M97 ${my + 4} q 3 8 6 0" fill="#ff7088" stroke="${L}" stroke-width="1.6"/>` : "");
  } else if (estado === "hambre") {
    h += `<ellipse cx="100" cy="${my + 3}" rx="4.5" ry="5" fill="#5a2020" stroke="${L}" stroke-width="2"/>
      <path d="M106 ${my + 5} q 2 7 0 10 q -3 -3 0 -10 Z" fill="#bfe6ff" stroke="#6ab0e0" stroke-width="1"/>`;
  } else {
    h += `<path d="M90 ${my + 6} Q 95 ${my - 1} 100 ${my + 4} Q 105 ${my - 1} 110 ${my + 6}" ${B}/>`;
  }
  // bigotes
  if (especie === "gato" || especie === "tigre") h += `<path d="M76 ${ny + 4} l-16 -3 M76 ${ny + 9} l-15 3 M124 ${ny + 4} l16 -3 M124 ${ny + 9} l15 3" stroke="${L}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`;
  // orejas caídas del perro (encima de la cabeza)
  if (especie === "perro") [-1, 1].forEach((s) => {
    h += `<path d="M${100 + s * 34} ${hy - 38} C ${100 + s * 62} ${hy - 44}, ${100 + s * 70} ${hy - 4}, ${100 + s * 58} ${hy + 18} C ${100 + s * 52} ${hy + 26}, ${100 + s * 42} ${hy + 14}, ${100 + s * 44} ${hy - 4} Z" fill="${osc}" ${S}/>`;
  });
  // hambre / huesos: rugido de panza o curita
  if (flaco) h += `<g transform="rotate(-20 ${100 + 30} ${hy - 30})"><rect x="${100 + 22}" y="${hy - 34}" width="18" height="8" rx="3" fill="#ffd9b0" stroke="${L}" stroke-width="1.5"/><path d="M${100 + 31} ${hy - 33} v6 M${100 + 28} ${hy - 30} h6" stroke="#e8a070" stroke-width="1.2"/></g>`;
  return h + "</svg>";
}

// ---------------------------------------------------------------- 🕹️ Minijuegos, mascota y cartera virtual
let mascota = null, jSub = "mascota";
const POS_FONDO = [[12, 22], [86, 18], [14, 70], [88, 72], [50, 10], [30, 40], [72, 42]];
function estadoMascota(m) {
  if (!m) return "feliz";
  if (Number(m.saldo) <= 0 || m.horas_sin_comer > 48) return "huesos";
  return m.horas_sin_comer > 24 ? "hambre" : "feliz";
}
async function cargarMascota() {
  try { mascota = await api("jugar", { accion: "estado" }); pintarMascota(); revisarLogros(); }
  catch (e) { estado(e.message || "No se pudo cargar tu mascota."); }
}
function pintarMascota() {
  const m = mascota, est = estadoMascota(m), cat = m.catalogo || {}, puestos = m.mascota.puestos || [], tiene = m.mascota.items || [];
  const fav = perfil && perfil.equipo_fav, especie = m.mascota.especie || "perro";
  const hex = c => /^#[0-9a-f]{6}$/i.test(c || "") ? c : null;
  const c1 = (fav && hex(fav.color)) || getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#c0392b";
  const c2 = (fav && hex(fav.color2) && fav.color2.toLowerCase() !== c1.toLowerCase() ? fav.color2 : "#ffffff");
  const corral = $("corral"); corral.className = "corral " + est + (est === "huesos" ? " triste" : "");
  $("pet").innerHTML = animalSVG(especie, est, c1, c2);
  const accs = $("accs"); accs.innerHTML = "";
  puestos.filter(k => cat[k] && k !== "jersey" && posAcc(especie, cat[k].tipo)).forEach(k => {
    const [x, y, t] = posAcc(especie, cat[k].tipo);
    const sp = el("span", "", cat[k].e); sp.style.cssText = `left:${x}%;top:${y}%;font-size:${t}rem`; accs.append(sp);
  });
  const sel = $("especies"); sel.innerHTML = "";
  const elegida = !!m.mascota.especie_elegida, CAMBIO = 1000000;
  Object.entries(ESPECIES).forEach(([k, n]) => {
    const actual = k === especie, b = el("button", "", (elegida && !actual ? "🔒 " : "") + n); b.type = "button";
    b.setAttribute("aria-pressed", String(actual));
    b.onclick = async () => {
      if (elegida && actual) return;
      if (elegida) {
        if (b.dataset.ok !== "1") {
          sel.querySelectorAll("button").forEach(x => { x.dataset.ok = ""; });
          b.dataset.ok = "1"; b.textContent = `¿Seguro? $1,000,000 y pierdes tus objetos · toca otra vez`;
          estado(`🔒 Cambiar a ${n.split(" ")[1]} cuesta $1,000,000 virtuales y pierdes todo lo que le compraste (accesorios y fondos).`);
          setTimeout(() => estado(""), 6000); return;
        }
      } else if (b.dataset.ok !== "1") {
        sel.querySelectorAll("button").forEach(x => { x.dataset.ok = ""; });
        b.dataset.ok = "1"; b.textContent = `Elegir ${n.split(" ")[1]} · toca otra vez`;
        estado("Tu primera elección es gratis, pero después cambiar cuesta $1,000,000 y pierdes tus objetos. Elige bien 😉");
        setTimeout(() => estado(""), 6000); return;
      }
      try { await api("jugar", { accion: "especie", especie: k }); estado(""); cargarMascota(); }
      catch (e) { estado(e.message); setTimeout(() => estado(""), 5000); b.dataset.ok = ""; b.textContent = (elegida ? "🔒 " : "") + n; }
    };
    sel.append(b);
  });
  $("especies-txt").textContent = elegida
    ? `🔒 Cambiar de animal cuesta $${CAMBIO.toLocaleString("es-MX")} virtuales y pierdes los objetos que le compraste.`
    : "🎁 Elige tu animal: la primera vez es gratis. Después, cambiar cuesta $1,000,000 y pierdes tus objetos.";
  $("playera-txt").textContent = fav ? `👕 Trae la playera de ${fav.nombre}.` : "👕 Elige tu equipo favorito (menú → ⭐ Mi equipo) y tu mascota usará su playera.";
  const fondo = $("fondo-items"); fondo.innerHTML = "";
  tiene.filter(k => cat[k] && cat[k].tipo === "fondo").forEach((k, i) => {
    const [x, y] = POS_FONDO[i % POS_FONDO.length], sp = el("span", "", cat[k].e); sp.style.cssText = `left:${x}%;top:${y}%;transform:translate(-50%,-50%)`; fondo.append(sp);
  });
  $("pet-nombre").textContent = (m.mascota.nombre || "Momio") + " ✏️";
  const txt = { feliz: "😄 Feliz y bien comido", hambre: "😐 Tiene hambre", huesos: Number(m.saldo) <= 0 ? "🦴 En los huesos: no tienes dinero" : "🦴 En los huesos: no ha comido" }[est];
  $("estado-pet").textContent = txt;
  const b = $("burbuja"); b.hidden = est === "feliz"; b.textContent = est === "huesos" ? "🦴 tengo hambre…" : "🍽️ ¿comemos?";
  $("mascota-punto").hidden = est === "feliz";
  $("w-saldo").textContent = "$" + Number(m.saldo).toLocaleString("es-MX", { maximumFractionDigits: 2 });
  $("w-det").textContent = `Ganado en apuestas: $${Number(m.ganado_apuestas).toLocaleString("es-MX")} · premios de hoy: $${Number(m.premios_hoy)}/60`;
  const hrs = Number(m.horas_sin_comer); $("hambre-barra").style.width = Math.min(100, hrs / 48 * 100) + "%";
  $("hambre-txt").textContent = hrs < 1 ? "Acaba de comer." : `Comió hace ${hrs < 24 ? Math.round(hrs) + " h" : Math.round(hrs / 24) + " día(s)"}. A las 24 h le da hambre y a las 48 h se pone en los huesos.`;
  $("j-tope").textContent = `Premios de hoy: $${Number(m.premios_hoy)} de $60. Lo principal se gana con tus apuestas ganadas.`;
  // tienda
  const t = $("tienda"); t.innerHTML = "";
  Object.entries(cat).filter(([k]) => k !== "jersey").sort((a, b) => a[1].p - b[1].p).forEach(([k, it]) => {
    const ya = tiene.includes(k), puesto = puestos.includes(k);
    const bt = el("button", "item" + (ya ? " tiene" : "") + (puesto ? " puesto" : "") + (!ya && Number(m.saldo) < it.p ? " caro" : "")); bt.type = "button";
    bt.append(el("span", "e", it.e), el("b", "", it.n),
      el("span", "pr", it.tipo === "comida" ? `$${it.p} · comida` : ya ? (it.tipo === "fondo" ? "✓ tuyo" : puesto ? "puesto · quitar" : "tuyo · poner") : "$" + it.p.toLocaleString("es-MX")));
    bt.onclick = async () => {
      try {
        if (ya && it.tipo !== "comida") { if (it.tipo !== "fondo") await api("jugar", { accion: "poner", item: k }); }
        else {
          if (bt.dataset.ok !== "1" && it.p >= 1000) { bt.dataset.ok = "1"; bt.querySelector(".pr").textContent = "¿Seguro? toca otra vez"; return; }
          await api("jugar", { accion: "comprar", item: k });
          if (it.tipo === "comida") { $("pet-wrap").classList.remove("come"); void $("pet-wrap").offsetWidth; $("pet-wrap").classList.add("come"); }
          if (navigator.vibrate) navigator.vibrate(15);
        }
        await cargarMascota();
      } catch (e) { estado(e.message || "No se pudo."); setTimeout(() => estado(""), 3000); }
    };
    t.append(bt);
  });
}
$("pet-nombre").addEventListener("click", async () => {
  const n = prompt("¿Cómo se llama tu mascota?", (mascota && mascota.mascota.nombre) || "Momio");
  if (n == null) return;
  try { await api("jugar", { accion: "nombre", nombre: n }); cargarMascota(); } catch (e) { estado(e.message); }
});
document.querySelectorAll("[data-j]").forEach(b => b.addEventListener("click", () => {
  jSub = b.dataset.j;
  document.querySelectorAll("[data-j]").forEach(x => x.setAttribute("aria-selected", String(x === b)));
  ["mascota", "juegos", "ranking"].forEach(k => $("j-" + k).hidden = k !== jSub);
  if (jSub === "ranking") cargarRanking();
  if (jSub === "mascota") cargarMascota();
}));
async function cargarRanking() {
  const c = $("j-ranking");
  try {
    const [r, gen] = await Promise.all([api("jugar", { accion: "ranking" }), api("jugar", { accion: "general" })]);
    if (!logrosDatos) await revisarLogros();
    c.innerHTML = "";
    c.append(el("h2", "", "🏆 Tabla general"), el("p", "hint", "Puntos: quiniela y pick'em ×3 · retos ganados ×5 · logros ×10 · mejores marcas de minijuegos de la semana."));
    const tg = el("div", "rk general");
    gen.forEach((x, i) => { const d = el("div", x.yo ? "yo" : ""), n = el("span", "", x.yo ? "Tú" : x.nombre);
      n.append(el("small", "", `⚽ ${x.quiniela} · ⚔️ ${x.retos} · 🏅 ${x.logros} · 🎯 ${x.juegos}`));
      d.append(el("span", "", ["🥇", "🥈", "🥉"][i] || i + 1 + "."), n, el("b", "num", String(x.puntos))); tg.append(d); });
    c.append(tg);
    pintarLogros(c);
    const NOM = { logos: "🛡️ Adivina el logo", penales: "⚽ Penales", tiro_libre: "🎯 Tiro libre", equipodoku: "🧩 Equipodoku", canasta: "🏀 Canasta", gol_campo: "🏈 Gol de campo" };
    c.append(el("h2", "", "🐾 Mascotas más ricas"));
    const rm = el("div", "rk");
    (r.mascotas || []).forEach((x, i) => { const d = el("div", x.yo ? "yo" : ""); d.append(el("span", "", ["🥇", "🥈", "🥉"][i] || i + 1 + "."),
      el("span", "", `${x.mascota} de ${x.yo ? "ti" : x.nombre} · ${x.items} cosas`), el("b", "num", "$" + Number(x.valor).toLocaleString("es-MX"))); rm.append(d); });
    c.append(rm);
    c.append(el("h2", "", "🎯 Mejores marcas de la semana"));
    let j = null, rk = null, i = 0;
    (r.juegos || []).forEach(x => {
      if (x.juego !== j) { j = x.juego; i = 0; c.append(el("div", "liga-cab", NOM[j] || j)); rk = el("div", "rk"); c.append(rk); }
      const d = el("div", x.yo ? "yo" : ""); d.append(el("span", "", ["🥇", "🥈", "🥉"][i] || i + 1 + "."), el("span", "", x.nombre), el("b", "num", String(x.mejor))); rk.append(d); i++;
    });
    if (!(r.juegos || []).length) c.append(el("p", "empty", "Nadie ha jugado esta semana."));
  } catch (e) { c.innerHTML = ""; c.append(el("p", "empty", e.message || "No se pudo cargar.")); }
}

// ---- marco de los juegos
let juegoActual = null, rafJ = null;
function abrirJuego(tit) {
  $("jm-tit").textContent = tit; $("jm-score").textContent = ""; $("jm-area").innerHTML = "";
  $("juego-modal").hidden = false; document.body.style.overflow = "hidden";
}
function cerrarJuego() { cancelAnimationFrame(rafJ); $("juego-modal").hidden = true; document.body.style.overflow = ""; juegoActual = null; }
$("jm-x").addEventListener("click", cerrarJuego);
async function finJuego(juego, puntos, total, extra = "") {
  cancelAnimationFrame(rafJ);
  const a = $("jm-area"); a.innerHTML = "";
  const f = el("div", "fin-juego");
  f.append(el("div", "big", puntos >= total * .8 ? "🏆" : puntos >= total * .5 ? "👏" : "😅"), el("div", "mensaje-j", `${puntos} de ${total}`));
  if (extra) f.append(el("p", "hint", extra));
  const p = el("p", "", "Guardando premio…"); f.append(p);
  const otra = el("button", "primary btn-grande", "Jugar otra vez"); otra.type = "button"; otra.onclick = () => JUEGOS[juego]();
  const salir = el("button", "", "Salir"); salir.type = "button"; salir.onclick = cerrarJuego;
  f.append(otra, salir); a.append(f);
  try {
    const r = await api("jugar", { accion: "premio", juego, puntos });
    p.textContent = r.ganaste > 0 ? `💰 +$${r.ganaste} para tu mascota${r.tope ? " (llegaste al tope de hoy)" : ""}` : "Ya llegaste al tope de premios de hoy ($60). Mañana hay más.";
    if (mascota) mascota.saldo = r.saldo;
  } catch (e) { p.textContent = e.message || "No se pudo guardar el premio."; }
}
const azar = a => a[Math.floor(Math.random() * a.length)];
const revolver = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// ---- 🛡️ Adivina el logo
let ligasLogo = null;
async function juegoLogos() {
  abrirJuego("🛡️ Adivina el logo");
  const a = $("jm-area");
  if (!ligasLogo) { a.append(el("p", "hint", "Cargando ligas…")); try { ligasLogo = await api("ligas_juego"); } catch (e) { a.innerHTML = ""; a.append(el("p", "empty", "No se pudieron cargar las ligas.")); return; } }
  a.innerHTML = "";
  let guardadas = ["soccer/mex.1", "soccer/eng.1"];
  try { guardadas = JSON.parse(localStorage.getItem("logo-ligas")) || guardadas; } catch (e) {}
  a.append(el("b", "", "¿De qué ligas?"));
  const sel = el("div", "ligas-sel");
  ligasLogo.forEach(l => { const lb = el("label"), ch = el("input"); ch.type = "checkbox"; ch.value = l.ruta; ch.checked = guardadas.includes(l.ruta); lb.append(ch, l.nombre); sel.append(lb); });
  a.append(sel, el("b", "", "¿Cómo quieres contestar?"));
  const modo = el("div", "seg"); let modoSel = "opciones";
  [["opciones", "🔘 Con opciones"], ["escribir", "⌨️ Escribiendo"]].forEach(([k, t]) => { const b = el("button", "", t); b.type = "button"; b.setAttribute("aria-selected", String(k === modoSel));
    b.onclick = () => { modoSel = k; modo.querySelectorAll("button").forEach(x => x.setAttribute("aria-selected", String(x === b))); }; modo.append(b); });
  const ir = el("button", "primary btn-grande", "¡Jugar!"); ir.type = "button";
  a.append(modo, ir);
  ir.onclick = async () => {
    const rutas = [...sel.querySelectorAll("input:checked")].map(x => x.value);
    if (!rutas.length) { estado("Elige al menos una liga."); return; }
    try { localStorage.setItem("logo-ligas", JSON.stringify(rutas)); } catch (e) {}
    ir.disabled = true; ir.textContent = "Cargando escudos…";
    let equipos = [];
    try { equipos = await api("equipos_quiz", { rutas }); } catch (e) {}
    if (equipos.length < 4) { ir.disabled = false; ir.textContent = "¡Jugar!"; estado("No hay suficientes escudos en esas ligas."); return; }
    rondaLogos(revolver(equipos), modoSel, 0, 0, Math.min(10, equipos.length));
  };
}
const normTxt = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
function lev01(a, b) {
  if (!a || !b) return 0; const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return 1 - d[b.length] / Math.max(a.length, b.length);
}
function rondaLogos(eqs, modo, i, pts, total) {
  if (i >= total) return finJuego("logos", pts, total);
  const a = $("jm-area"); a.innerHTML = ""; $("jm-score").textContent = `${i + 1}/${total} · ✓ ${pts}`;
  const e = eqs[i], img = el("img", "logo-grande"); img.src = e.logo; img.alt = "¿De qué equipo es este escudo?";
  a.append(img);
  const sig = ok => { if (ok && navigator.vibrate) navigator.vibrate(12); setTimeout(() => rondaLogos(eqs, modo, i + 1, pts + (ok ? 1 : 0), total), ok ? 650 : 1300); };
  if (modo === "opciones") {
    const ops = revolver([e, ...revolver(eqs.filter(x => x !== e)).slice(0, 3)]), g = el("div", "opciones4");
    ops.forEach(o => { const b = el("button", "", o.nombre); b.type = "button"; b.onclick = () => {
      g.querySelectorAll("button").forEach(x => { x.disabled = true; if (x.textContent === e.nombre) x.classList.add("bien"); });
      if (o !== e) b.classList.add("mal"); sig(o === e); }; g.append(b); });
    a.append(g);
  } else {
    const f = el("form"), inp = el("input"), ok = el("button", "primary", "Contestar"), msg = el("div", "mensaje-j");
    inp.placeholder = "Nombre del equipo"; inp.autocomplete = "off"; ok.type = "submit";
    const pas = el("button", "", "No sé"); pas.type = "button";
    f.append(inp, ok, pas); a.append(f, msg); setTimeout(() => inp.focus(), 50);
    const resolver = (bien) => { inp.disabled = ok.disabled = pas.disabled = true; msg.textContent = bien ? "✅ ¡Bien!" : `❌ Era ${e.nombre}`; msg.className = "mensaje-j " + (bien ? "pos" : "neg"); sig(bien); };
    f.onsubmit = ev => { ev.preventDefault(); const r = normTxt(inp.value); if (!r) return;
      const bien = [e.nombre, ...(e.claves || []), e.abrev].some(c => { const n = normTxt(c); return n && (n === r || lev01(n, r) >= .78 || (r.length >= 4 && n.split(" ").some(w => w.length >= 4 && lev01(w, r) >= .8))); });
      resolver(bien); };
    pas.onclick = () => resolver(false);
  }
}

// ---- ⚽ Penales
// ---------------------------------------------------------------- ⚽ Motor de futbol en 3D (Penales y Tiro libre)
// Mundo en metros: x = lado (0 = centro de la portería), y = altura, z = profundidad (la línea de gol está en z = 0, la cancha en z < 0).
// El resultado sale de la geometría (dónde cruza el balón y dónde están las manos del portero), así que lo que ves es lo que pasó.
const F3 = { ANCHO: 7.32, ALTO: 2.44, R: 0.11, G: 9.8 };
function f3Sonido() {
  let ctx = null;
  const ok = () => { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); return ctx; } catch (e) { return null; } };
  const ruido = (dur, frec, q, vol, sube = 0) => {
    const c = ok(); if (!c) return;
    const n = c.sampleRate * dur, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1);
    const s = c.createBufferSource(); s.buffer = b;
    const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = frec; f.Q.value = q;
    const g = c.createGain(), t = c.currentTime;
    g.gain.setValueAtTime(sube ? 0.0001 : vol, t);
    if (sube) { g.gain.exponentialRampToValueAtTime(vol, t + sube); }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(c.destination); s.start();
  };
  return {
    patada: () => { const c = ok(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + .12); g.gain.setValueAtTime(.5, t); g.gain.exponentialRampToValueAtTime(.001, t + .15);
      o.connect(g); g.connect(c.destination); o.start(); o.stop(t + .16); ruido(.06, 2000, .8, .25); },
    poste: () => { const c = ok(); if (!c) return; [880, 1320].forEach((fq, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = "triangle"; o.frequency.value = fq; g.gain.setValueAtTime(.18 / (i + 1), t); g.gain.exponentialRampToValueAtTime(.001, t + .7); o.connect(g); g.connect(c.destination); o.start(); o.stop(t + .7); }); },
    gol: () => { ruido(2.4, 900, .5, .35, .25); ruido(1.6, 2400, 1.2, .12, .1); },
    uy: () => ruido(1.1, 500, .7, .22, .15),
    guante: () => ruido(.12, 700, 1.5, .4),
    iniciar: ok,
  };
}

function motorFutbol(opts) {
  // opts: { modo: "penal" | "libre", dist, lado, barrera, titulo, juego, tiros, alTerminar }
  const a = $("jm-area"); a.innerHTML = "";
  const marco = el("div", "f3"); a.append(marco);
  const cv = document.createElement("canvas"); cv.className = "f3-canvas"; marco.append(cv);
  const hud = el("div", "f3-hud"); marco.append(hud);
  const aviso = el("div", "f3-aviso"); marco.append(aviso);
  let fan = null;
  if (opts.fan) { fan = document.createElement("img"); fan.className = "f3-pet"; fan.src = opts.fan.src; fan.alt = "Tu mascota"; marco.append(fan); }
  const ayuda = el("p", "hint f3-ayuda", opts.modo === "penal"
    ? "Toca la portería donde quieres tirar. La mira tiembla: entre más esperes, más firme. El portero adivina un lado… ¡engáñalo!"
    : "Desliza desde el balón hacia la portería: más largo y rápido = más fuerte; en curva = con efecto para librar la barrera.");
  a.append(ayuda);
  const snd = f3Sonido();
  const W = 360, H = 480, dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext("2d"); g.scale(dpr, dpr);
  let HZ = 112;                                  // línea del horizonte en pantalla (depende del modo)
  let tiro = 0, puntos = 0, marcas = [], estado = "listo", tShot = 0, sacudida = 0, slow = 1, fin = null;
  let esc = null;                                 // escenario del tiro actual
  let ball, keeper, wall, trail, red, particulas, mira, swipe, prediccion;

  // ---------- proyección
  const cam = { x: 0, y: 1.65, z: -16, f: 600, yaw: 0, cs: 1, sn: 0 };
  // cámara detrás del balón, girada para ver el centro de la portería
  const P = (x, y, z) => { const dx = x - cam.x, dz0 = z - cam.z, xr = dx * cam.cs - dz0 * cam.sn, d = Math.max(0.2, dx * cam.sn + dz0 * cam.cs);
    return { x: W / 2 + cam.f * xr / d, y: HZ - cam.f * (y - cam.y) / d, s: cam.f / d }; };

  // ---------- fondo (estadio) pre-pintado
  const fondo = document.createElement("canvas"); fondo.width = W * dpr; fondo.height = H * dpr;
  let hzFondo = null;
  const pintarFondo = () => {
    if (hzFondo === HZ) return; hzFondo = HZ;
    const b = fondo.getContext("2d"); b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, fondo.width, fondo.height); b.scale(dpr, dpr);
    const cielo = b.createLinearGradient(0, 0, 0, HZ); cielo.addColorStop(0, "#081322"); cielo.addColorStop(1, "#1d3550");
    b.fillStyle = cielo; b.fillRect(0, 0, W, HZ);
    // tribuna con público
    const tr = b.createLinearGradient(0, 38, 0, HZ); tr.addColorStop(0, "#1a1f2b"); tr.addColorStop(1, "#2b3242");
    b.fillStyle = tr; b.fillRect(0, 38, W, HZ - 38);
    const cols = ["#e74c3c", "#f1c40f", "#ecf0f1", "#3498db", "#2ecc71", "#e67e22", "#9b59b6", "#ffffff"];
    for (let i = 0; i < 900; i++) { b.fillStyle = cols[i % cols.length]; b.globalAlpha = .35 + Math.random() * .45;
      const y = 42 + Math.random() * (HZ - 50); b.fillRect(Math.random() * W, y, 1.6 + y / 90, 1.6 + y / 90); }
    b.globalAlpha = 1;
    // anuncios
    b.fillStyle = "#0e5132"; b.fillRect(0, HZ - 14, W, 14);
    b.fillStyle = "rgba(255,255,255,.85)"; b.font = "bold 9px system-ui"; b.textAlign = "center";
    for (let x = 0; x < W + 200; x += 210) b.fillText("BITÁCORA · APUESTA CON CABEZA", x + 60, HZ - 4);
    // reflectores
    [[40, 18], [W - 40, 18]].forEach(([x, y]) => { const r = b.createRadialGradient(x, y, 0, x, y, 70); r.addColorStop(0, "rgba(255,255,230,.55)"); r.addColorStop(1, "rgba(255,255,230,0)");
      b.fillStyle = r; b.fillRect(x - 70, y - 70, 140, 140); b.fillStyle = "#fffbe0"; b.fillRect(x - 12, y - 4, 24, 8); });
  };

  // ---------- escenario de cada tiro
  function nuevoTiro() {
    estado = "listo"; slow = 1; fin = null; trail = []; particulas = []; swipe = null; aviso.className = "f3-aviso";
    const dist = opts.modo === "penal" ? 11 : 18 + Math.random() * 8;
    const lado = opts.modo === "penal" ? 0 : (Math.random() * 2 - 1) * 7;
    esc = { dist, lado };
    if (opts.modo === "penal") { HZ = 112; cam.x = 0; cam.y = 1.2; cam.z = -dist - 2.3; cam.f = 560; cam.yaw = 0; }
    else {
      HZ = 84; cam.y = 2.4; cam.f = 760;
      cam.yaw = Math.atan2(0 - lado, dist);                                   // mira hacia el centro de la portería
      cam.x = lado - Math.sin(cam.yaw) * 6; cam.z = -dist - Math.cos(cam.yaw) * 6;
    }
    cam.cs = Math.cos(cam.yaw); cam.sn = Math.sin(cam.yaw);
    pintarFondo();
    ball = { x: lado, y: F3.R, z: -dist, vx: 0, vy: 0, vz: 0, spin: 0, dip: 0, rot: 0, vivo: false, dentro: false };
    keeper = { x: 0, y: 0, ang: 0, tx: 0, ty: 0, t0: 0, reaccion: 0, dir: 0, salto: 0, listo: false, atajo: false, mano: null };
    red = { x: 0, y: 0, fuerza: 0 };
    wall = [];
    if (opts.modo === "libre") {
      // barrera a 9.15 m del balón, en la línea hacia el centro de la portería, tapando el palo cercano
      const dx = 0 - lado, dz = dist, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
      const cx = lado + ux * 9.15, cz = -dist + uz * 9.15;
      const n = Math.abs(lado) > 4 ? 4 : 3, cerca = Math.sign(lado || 1) * 1.6;
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 0.55 + cerca * 0.45;
        wall.push({ x: cx + off * uz, z: cz - off * ux * 0.2, salto: 0, color: ["#c0392b", "#c0392b", "#c0392b", "#c0392b"][i] });
      }
    }
    mira = { x: 0, y: 1.2, t: 0, vx: 0, vy: 0 };
    pintarHud();
  }
  function pintarHud() {
    hud.innerHTML = `<span>${Array.from({ length: opts.tiros }, (_, i) => `<i class="${marcas[i] || ""}"></i>`).join("")}</span>
      <b>${puntos} pts</b><small>${opts.modo === "libre" ? `${esc.dist.toFixed(0)} m` : "Penal"}</small>`;
  }

  // ---------- física
  function paso(dt) {
    if (!ball.vivo) return;
    ball.vx += ball.spin * ball.vz * 0.012 * dt;          // efecto Magnus
    ball.vy -= (F3.G + (ball.z < 0 ? ball.dip : 0)) * dt;  // la gravedad + el "efecto hacia abajo"
    ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
    ball.rot += (Math.abs(ball.vz) + Math.abs(ball.spin) * 3) * dt * 2;
    if (ball.y < F3.R) { ball.y = F3.R; ball.vy = -ball.vy * 0.45; ball.vz *= .8; ball.vx *= .8; }
    trail.push({ x: ball.x, y: ball.y, z: ball.z }); if (trail.length > 14) trail.shift();
    // barrera
    wall.forEach(w => {
      const top = 1.82 + w.salto;
      if (!fin && Math.abs(ball.z - w.z) < 0.25 && Math.abs(ball.x - w.x) < 0.32 && ball.y < top + F3.R) {
        resultado("barrera"); ball.vz = -Math.abs(ball.vz) * 0.35; ball.vy = 3; ball.vx += (ball.x - w.x) * 6; snd.guante();
      }
    });
    // portero
    if (!fin && ball.vz > 0 && ball.z > -0.6 && ball.z < 0.15 && !keeper.atajo) {
      const h = manos();
      const d = distSeg(ball.x, ball.y, h.ax, h.ay, h.bx, h.by);
      if (d < 0.32 + F3.R) {
        keeper.atajo = true; resultado("atajada"); snd.guante();
        ball.vz = -Math.abs(ball.vz) * 0.25; ball.vx = (ball.x - keeper.x) * 4 + (Math.random() - .5) * 3; ball.vy = 2 + Math.random() * 2;
      }
    }
    // línea de gol
    if (!fin && ball.z >= 0 && ball.vz > 0) {
      const ax = Math.abs(ball.x), mitad = F3.ANCHO / 2;
      const poste = (Math.abs(ax - mitad) < F3.R + 0.06 && ball.y < F3.ALTO + 0.06) || (Math.abs(ball.y - F3.ALTO) < F3.R + 0.06 && ax < mitad + 0.06);
      if (poste) { resultado("poste"); snd.poste(); ball.vz = -ball.vz * 0.55; ball.vx += (ball.x > 0 ? -1 : 1) * (ax > mitad - .1 ? 2 : 0); ball.vy = Math.abs(ball.vy) * .3 + 1; sacudida = 6; }
      else if (ax < mitad && ball.y < F3.ALTO) {
        const escuadra = ax > mitad - 0.75 && ball.y > F3.ALTO - 0.6;
        resultado(escuadra ? "escuadra" : "gol"); ball.dentro = true; red.x = ball.x; red.y = ball.y; red.fuerza = 1;
      } else resultado(ball.y >= F3.ALTO ? "arriba" : "desviado");
    }
    if (ball.dentro && ball.z > 1.7) { ball.z = 1.7; ball.vz = -ball.vz * 0.15; ball.vx *= .3; }
    if (ball.z > 6 || ball.z < -40 || Math.abs(ball.x) > 30) ball.vivo = false;
  }
  function distSeg(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)));
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }
  // el cuerpo del portero como un "palo" de los pies a las manos, girado según el lance
  function manos() {
    const cx = keeper.x, cy = 1.0 + keeper.y, ang = keeper.ang;
    const largo = 1.15 + Math.abs(Math.sin(ang)) * 0.35;           // estirado alcanza más
    const ux = Math.sin(ang), uy = Math.cos(ang);
    return { ax: cx - ux * 0.9, ay: Math.max(0, cy - uy * 0.9), bx: cx + ux * largo, by: cy + uy * largo, cx, cy };
  }
  // dónde cruzará el balón la línea de gol (simulación rápida)
  function predecir() {
    const b = { ...ball }; let t = 0;
    for (let i = 0; i < 600 && b.z < 0; i++) { const dt = 1 / 240; b.vx += b.spin * b.vz * 0.012 * dt; b.vy -= (F3.G + b.dip) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < F3.R) { b.y = F3.R; b.vy = -b.vy * .45; } t += dt; }
    return { x: b.x, y: b.y, t };
  }
  function moverPortero(dt, t) {
    // antes del tiro: se balancea
    if (estado === "listo" || estado === "apuntando") { keeper.x = Math.sin(performance.now() / 600) * 0.25; keeper.ang = 0; keeper.y = 0; return; }
    if (t < keeper.reaccion) return;
    const k = Math.min(1, (t - keeper.reaccion) / keeper.dur);
    const e = 1 - Math.pow(1 - k, 3);
    keeper.x = keeper.x0 + (keeper.tx - keeper.x0) * e;
    keeper.y = Math.sin(Math.min(1, k * 1.2) * Math.PI) * keeper.salto + (keeper.ty > 1.6 ? 0.3 * e : 0);
    const lateral = keeper.tx - keeper.x0;
    // se lanza (gira) si tiene que ir lejos o arriba; si va a ras de suelo se tira acostado
    const objetivoAng = Math.abs(lateral) < 0.6 ? 0 : Math.sign(lateral) * Math.min(1.35, Math.abs(lateral) * 0.42 + (keeper.ty < 0.7 ? 0.45 : 0));
    keeper.ang = objetivoAng * e;
  }
  function decidePortero(pred) {
    const t = pred.t;
    keeper.x0 = keeper.x;
    if (opts.modo === "penal") {
      // en penales el portero se juega un lado justo al patear
      keeper.reaccion = 0.06;
      const adivina = Math.random() < 0.42;
      const lados = [-2.4, 0, 2.4];
      let tx = adivina ? pred.x : azar(lados.filter(l => Math.abs(l - pred.x) > 1.4));
      tx = Math.max(-3.1, Math.min(3.1, tx + (Math.random() - .5) * 0.6));
      keeper.tx = tx; keeper.ty = adivina ? pred.y : 0.6 + Math.random();
    } else {
      keeper.reaccion = 0.16 + Math.random() * 0.1;
      const ruido = 0.35 + Math.abs(ball.spin) * 0.08 + Math.max(0, Math.hypot(ball.vx, ball.vz) - 24) * 0.04;
      keeper.tx = Math.max(-3.2, Math.min(3.2, pred.x + (Math.random() - .5) * 2 * ruido));
      keeper.ty = pred.y;
    }
    keeper.salto = Math.max(0, Math.min(0.95, keeper.ty - 1.2));
    const distancia = Math.abs(keeper.tx - keeper.x0);
    keeper.dur = Math.max(0.28, distancia / 6.5);                     // velocidad máxima del lance
    if (opts.modo === "libre" && keeper.reaccion + keeper.dur > t) keeper.dur = Math.max(0.2, keeper.dur);
  }

  // ---------- resultado
  const TEXTOS = { gol: ["¡GOOOL!", "pos", 1], escuadra: ["¡A LA ESCUADRA!", "pos", 2], atajada: ["¡ATAJADA!", "neg", 0], poste: ["¡AL POSTE!", "neg", 0],
    arriba: ["¡POR ARRIBA!", "neg", 0], desviado: ["¡DESVIADO!", "neg", 0], barrera: ["¡EN LA BARRERA!", "neg", 0] };
  function resultado(tipo) {
    if (fin) return;
    fin = tipo; const [txt, cls, pts] = TEXTOS[tipo];
    puntos += pts; marcas.push(pts ? (pts > 1 ? "top" : "si") : "no");
    if (fan) { fan.className = "f3-pet"; void fan.offsetWidth; fan.className = "f3-pet " + (pts ? "festeja" : "triste"); }
    if (pts) { snd.gol(); sacudida = 10; confeti(); if (navigator.vibrate) navigator.vibrate([20, 40, 30]); }
    else { snd.uy(); if (navigator.vibrate) navigator.vibrate(60); }
    if (tipo === "poste" || (pts === 0 && Math.abs(ball.z) < 0.8)) slow = 0.35;
    setTimeout(() => { aviso.textContent = txt + (pts === 2 ? " +2" : ""); aviso.className = "f3-aviso ver " + cls; pintarHud(); }, 120);
    setTimeout(() => { tiro++; if (tiro >= opts.tiros) { estado = "fin"; finJuego(opts.juego, puntos, opts.max || opts.tiros); } else nuevoTiro(); }, 2100);
  }
  function confeti() {
    const p = P(red.x, red.y, 0);
    for (let i = 0; i < 70; i++) particulas.push({ x: p.x, y: p.y, vx: (Math.random() - .5) * 260, vy: -Math.random() * 260 - 60, v: 1,
      c: ["#f1c40f", "#2ecc71", "#ecf0f1", "#e74c3c", "#3498db"][i % 5], r: 2 + Math.random() * 3 });
  }

  // ---------- disparo
  function patear(vx, vy, vz, spin, dip = 0) {
    snd.iniciar(); snd.patada();
    ball.vx = vx; ball.vy = vy; ball.vz = vz; ball.spin = spin; ball.dip = dip; ball.vivo = true;
    estado = "volando"; tShot = 0; ayuda.style.opacity = .35;
    decidePortero(predecir());
  }
  function toque(ev) {
    const r = cv.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * W / r.width, y: (ev.clientY - r.top) * H / r.height, t: performance.now() };
  }
  cv.addEventListener("pointerdown", ev => {
    if (estado !== "listo") return;
    snd.iniciar(); cv.setPointerCapture(ev.pointerId);
    const p = toque(ev);
    if (opts.modo === "penal") {
      // apuntar a la portería: el tiro va a donde toques, más el temblor de la mira
      const gz = 0, d = gz - cam.z, x = cam.x + (p.x - W / 2) * d / cam.f, y = cam.y + (HZ - p.y) * d / cam.f;
      if (y < -0.3 || y > F3.ALTO + 1.2 || Math.abs(x) > F3.ANCHO / 2 + 1.5) return;
      const temblor = 0.35 * Math.max(0.25, 1 - mira.t / 2.5);
      const tx = x + (Math.random() - .5) * 2 * temblor, ty = Math.max(0.12, y + (Math.random() - .5) * 2 * temblor);
      const T = 0.48, dz = esc.dist;
      patear((tx - ball.x) / T, (ty - ball.y + 0.5 * F3.G * T * T) / T, dz / T, 0);
      return;
    }
    const b = P(ball.x, ball.y, ball.z);
    if (Math.hypot(p.x - b.x, p.y - b.y) > 110 && p.y < H * 0.55) return;
    swipe = [p]; estado = "apuntando";
  });
  cv.addEventListener("pointermove", ev => { if (estado === "apuntando" && swipe) { swipe.push(toque(ev)); if (swipe.length > 60) swipe.splice(1, 1); } });
  const soltar = () => {
    if (estado !== "apuntando" || !swipe) return;
    const s = swipe, a0 = s[0], a1 = s[s.length - 1];
    const dx = a1.x - a0.x, dy = a0.y - a1.y, largo = Math.hypot(dx, dy), dur = Math.max(60, a1.t - a0.t);
    if (largo < 40 || dy < 25) { estado = "listo"; swipe = null; return; }
    // curva: cuánto se separa el dedo de la línea recta (a la izq. o der.)
    let curva = 0; s.forEach(q => { const c = ((q.x - a0.x) * dy - (a0.y - q.y) * dx) / largo; if (Math.abs(c) > Math.abs(curva)) curva = c; });
    const vel = Math.min(1, largo / 260) * 0.55 + Math.min(1, 400 / dur) * 0.45;
    const rapidez = 18 + vel * 12;                                  // 18 a 30 m/s
    const dirX = dx / largo;
    // apuntas a un punto de la portería: el ángulo del dedo = lado, lo largo del trazo = altura
    const ancho = F3.ANCHO / 2 + 1.2;
    const tx = Math.max(-ancho, Math.min(ancho, ball.x * 0 + (dx / dy) * 7));
    const ty = Math.max(0.15, 0.2 + (dy - 80) / 170 * 2.6);
    const dist = Math.hypot(tx - ball.x, esc.dist), T = dist / rapidez;
    const ang = Math.atan2(tx - ball.x, esc.dist);
    const vz = rapidez * Math.cos(ang), vx = rapidez * Math.sin(ang);
    // la comba: el balón sube sobre la barrera y cae a donde apuntaste (los tiros bajos y muy fuertes pegan en la barrera)
    const tw = 9.15 / rapidez, hw = 1.55 + (ty - 0.2) * 0.5 + (1 - vel) * 0.45;
    let acc = 2 * ((hw - ball.y) * T - (ty - ball.y) * tw) / (tw * T * (T - tw));
    acc = Math.max(F3.G, Math.min(F3.G + 14, acc));
    const vy = (ty - ball.y + 0.5 * acc * T * T) / T, dip = acc - F3.G;
    const spin = Math.max(-1, Math.min(1, -curva / 70)) * 9;
    swipe = null; patear(vx, vy, vz, spin, dip);
  };
  cv.addEventListener("pointerup", soltar); cv.addEventListener("pointercancel", soltar);

  // ---------- dibujo
  function dibujarCancha() {
    // pasto con franjas en perspectiva
    g.fillStyle = "#2c8a47"; g.fillRect(0, HZ, W, H - HZ);
    for (let i = -40; i < 4; i += 2) {
      const a1 = P(-40, 0, i), a2 = P(40, 0, i), b1 = P(-40, 0, i + 1), b2 = P(40, 0, i + 1);
      if (a1.y < HZ) continue;
      g.fillStyle = "#33994f"; g.beginPath(); g.moveTo(a1.x, a1.y); g.lineTo(a2.x, a2.y); g.lineTo(b2.x, b2.y); g.lineTo(b1.x, b1.y); g.fill();
    }
    const v = g.createLinearGradient(0, HZ, 0, H); v.addColorStop(0, "rgba(0,0,0,.25)"); v.addColorStop(.3, "rgba(0,0,0,0)"); g.fillStyle = v; g.fillRect(0, HZ, W, H - HZ);
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1.6;
    const linea = (pts) => { g.beginPath(); pts.forEach(([x, z], i) => { const p = P(x, 0, z); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); }); g.stroke(); };
    linea([[-30, 0], [30, 0]]);                                         // línea de gol
    linea([[-20.16, 0], [-20.16, -16.5], [20.16, -16.5], [20.16, 0]]);  // área grande
    linea([[-9.16, 0], [-9.16, -5.5], [9.16, -5.5], [9.16, 0]]);        // área chica
    const pm = P(0, 0, -11); g.fillStyle = "#fff"; g.beginPath(); g.ellipse(pm.x, pm.y, 2.2 * pm.s / 30, 1.2 * pm.s / 30, 0, 0, 7); g.fill();
    g.beginPath(); for (let k = 0; k <= 20; k++) { const an = -0.93 + k * 0.093, p = P(Math.sin(an) * 9.15, 0, -11 - Math.cos(an) * 9.15); k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke();
  }
  function dibujarPorteria() {
    const m = F3.ANCHO / 2, A = F3.ALTO, fondoZ = 1.9;
    // red con abombado
    g.strokeStyle = "rgba(255,255,255,.38)"; g.lineWidth = .8;
    const bulto = (x, y) => { if (!red.fuerza) return 0; const d = Math.hypot(x - red.x, y - red.y); return red.fuerza * 0.55 * Math.exp(-d * d / 0.9); };
    for (let x = -m; x <= m + .01; x += 0.36) { g.beginPath(); for (let y = 0; y <= A + .01; y += 0.25) { const p = P(x, y, fondoZ * (0.45 + 0.55 * (1 - y / A)) + bulto(x, y)); y ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke(); }
    for (let y = 0; y <= A + .01; y += 0.3) { g.beginPath(); for (let x = -m; x <= m + .01; x += 0.36) { const p = P(x, y, fondoZ * (0.45 + 0.55 * (1 - y / A)) + bulto(x, y)); x > -m ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke(); }
    // laterales y techo
    [[-m], [m]].forEach(([x]) => { for (let z = 0; z <= fondoZ; z += 0.38) { const a1 = P(x, 0, z), a2 = P(x, A * (1 - 0.45 * z / fondoZ), z); g.beginPath(); g.moveTo(a1.x, a1.y); g.lineTo(a2.x, a2.y); g.stroke(); } });
    // postes con sombra
    const poste = (x1, y1, x2, y2) => { const a1 = P(x1, y1, 0), a2 = P(x2, y2, 0); g.lineCap = "round";
      g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 0.12 * a1.s + 2; g.beginPath(); g.moveTo(a1.x + 2, a1.y + 1); g.lineTo(a2.x + 2, a2.y + 1); g.stroke();
      g.strokeStyle = "#f7f7f7"; g.lineWidth = 0.12 * a1.s; g.beginPath(); g.moveTo(a1.x, a1.y); g.lineTo(a2.x, a2.y); g.stroke(); };
    poste(-m, 0, -m, A); poste(m, 0, m, A); poste(-m, A, m, A);
  }
  function dibujarPersona(x, z, alto, color, ang = 0, yExtra = 0, brazos = 0, guantes = false) {
    // persona estilizada en el plano (x, y) a la profundidad z
    const base = P(x, yExtra, z), s = base.s;
    g.save(); g.translate(base.x, base.y - (1.0) * s); g.rotate(ang); g.translate(0, 1.0 * s);
    const u = s;                                         // 1 metro en pantalla
    // sombra
    g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(0, 2, 0.35 * u, 0.07 * u, 0, 0, 7); g.fill();
    // piernas
    g.fillStyle = "#1b1b1b"; g.fillRect(-0.17 * u, -0.85 * u, 0.13 * u, 0.85 * u); g.fillRect(0.04 * u, -0.85 * u, 0.13 * u, 0.85 * u);
    g.fillStyle = "#f4f4f4"; g.fillRect(-0.19 * u, -0.06 * u, 0.17 * u, 0.06 * u); g.fillRect(0.02 * u, -0.06 * u, 0.17 * u, 0.06 * u);
    // short
    g.fillStyle = "#111"; g.fillRect(-0.21 * u, -0.98 * u, 0.42 * u, 0.22 * u);
    // torso
    const gr = g.createLinearGradient(-0.25 * u, 0, 0.25 * u, 0); gr.addColorStop(0, color); gr.addColorStop(1, shade(color, -30));
    g.fillStyle = gr; rr(-0.24 * u, -1.52 * u, 0.48 * u, 0.58 * u, 0.1 * u);
    // brazos
    g.strokeStyle = color; g.lineCap = "round"; g.lineWidth = 0.12 * u;
    const br = -1.42 * u, ab = brazos;                   // 0 = abajo, 1 = arriba
    [[-1, -0.22], [1, 0.22]].forEach(([sgn, bx]) => {
      const ex = bx * u + sgn * (0.35 - 0.2 * ab) * u, ey = br + (0.45 - 1.05 * ab) * u;
      g.beginPath(); g.moveTo(bx * u, br); g.lineTo(ex, ey); g.stroke();
      if (guantes) { g.fillStyle = "#2ecc71"; g.beginPath(); g.arc(ex, ey, 0.09 * u, 0, 7); g.fill(); g.fillStyle = "#fff"; g.fillRect(ex - 0.03 * u, ey - 0.02 * u, 0.06 * u, 0.04 * u); }
    });
    // cabeza
    g.fillStyle = "#e0ac69"; g.beginPath(); g.arc(0, -1.66 * u, 0.13 * u, 0, 7); g.fill();
    g.fillStyle = "#2b1a10"; g.beginPath(); g.arc(0, -1.7 * u, 0.13 * u, Math.PI, 0); g.fill();
    g.restore();
  }
  function shade(hex, p) { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, v + p)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.fill(); }
  function dibujarPortero() {
    const enAire = keeper.y > 0.05 || Math.abs(keeper.ang) > 0.1;
    if (opts.pet && opts.pet.complete && opts.pet.naturalWidth) {
      // tu mascota de portera: mismo cuerpo (y misma zona de atajada), con guantes en las manos
      const h = manos(), c = P(h.cx, h.cy, -0.25), s = c.s, tam = 2.0 * s;
      const sombra = P(keeper.x, 0, -0.25); g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(sombra.x, sombra.y, 0.45 * s, 0.09 * s, 0, 0, 7); g.fill();
      g.save(); g.translate(c.x, c.y); g.rotate(keeper.ang); g.drawImage(opts.pet, -tam / 2, -tam * 0.62, tam, tam); g.restore();
      [P(h.bx + 0.25, h.by, -0.25), P(h.bx - 0.25, h.by, -0.25)].forEach(q => { g.fillStyle = "#2ecc71"; g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, 0.13 * s, 0, 7); g.fill(); g.stroke(); });
      return;
    }
    dibujarPersona(keeper.x, -0.25, 1.85, "#f2c200", keeper.ang, keeper.y, enAire || estado === "listo" ? 0.85 : 0.35, true);
  }
  function dibujarBalon() {
    const p = P(ball.x, ball.y, ball.z), sombra = P(ball.x, 0, ball.z), r = Math.max(2.5, F3.R * p.s);
    g.fillStyle = `rgba(0,0,0,${Math.max(.08, .35 - ball.y * .06)})`; g.beginPath(); g.ellipse(sombra.x, sombra.y, r * 1.1, r * .35, 0, 0, 7); g.fill();
    // estela
    if (estado === "volando") trail.forEach((t, i) => { const q = P(t.x, t.y, t.z); g.fillStyle = `rgba(255,255,255,${i / trail.length * .25})`; g.beginPath(); g.arc(q.x, q.y, Math.max(1, F3.R * q.s * i / trail.length), 0, 7); g.fill(); });
    const gr = g.createRadialGradient(p.x - r * .35, p.y - r * .35, r * .1, p.x, p.y, r); gr.addColorStop(0, "#fff"); gr.addColorStop(1, "#c9cdd2");
    g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.clip(); g.fillStyle = "#222";
    for (let k = 0; k < 5; k++) { const an = ball.rot + k * 1.256, px = p.x + Math.cos(an) * r * .62, py = p.y + Math.sin(an * .7) * r * .55;
      g.beginPath(); for (let j = 0; j < 5; j++) { const a2 = j * 1.256 + ball.rot; const xx = px + Math.cos(a2) * r * .25, yy = py + Math.sin(a2) * r * .25; j ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.fill(); }
    g.restore(); g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.stroke();
  }
  function dibujarMira(t) {
    if (opts.modo !== "penal" || estado !== "listo") return;
    mira.t += t;
    const temblor = 0.35 * Math.max(0.25, 1 - mira.t / 2.5), now = performance.now() / 1000;
    const p = P(Math.sin(now * 2.1) * temblor * 2, 1.2 + Math.cos(now * 2.7) * temblor, 0);
    g.strokeStyle = "rgba(255,230,0,.9)"; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 10 + temblor * 14, 0, 7); g.stroke();
    g.fillStyle = "rgba(255,230,0,.95)"; g.beginPath(); g.arc(p.x, p.y, 2.5, 0, 7); g.fill();
  }
  function dibujarSwipe() {
    if (!swipe || swipe.length < 2) return;
    g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 5; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); swipe.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.stroke();
  }

  // ---------- ciclo
  let ultimo = performance.now();
  function cuadro(now) {
    if (estado === "fin" || $("juego-modal").hidden || !cv.isConnected) return;
    let dt = Math.min(0.033, (now - ultimo) / 1000); ultimo = now;
    const dts = dt * slow;
    if (estado === "volando") { tShot += dts; for (let i = 0; i < 4; i++) paso(dts / 4); }
    moverPortero(dts, tShot);
    wall.forEach(w => { if (estado === "volando") w.salto = Math.max(0, Math.sin(Math.min(1, Math.max(0, (tShot - 0.12) / 0.55)) * Math.PI) * 0.22); });
    if (red.fuerza) red.fuerza = Math.max(0, red.fuerza - dt * 0.9);
    if (slow < 1) slow = Math.min(1, slow + dt * 0.7);
    g.save();
    if (sacudida > 0) { g.translate((Math.random() - .5) * sacudida, (Math.random() - .5) * sacudida); sacudida *= 0.88; if (sacudida < .3) sacudida = 0; }
    g.drawImage(fondo, 0, 0, W, H);
    dibujarCancha(); dibujarPorteria();
    // orden por profundidad: portero, barrera, balón
    const cosas = [{ z: -0.25, d: dibujarPortero }, ...wall.map(w => ({ z: w.z, d: () => dibujarPersona(w.x, w.z, 1.82, w.color, 0, w.salto, w.salto > .05 ? 1 : 0.15) })), { z: ball.z, d: dibujarBalon }];
    cosas.sort((a, b) => b.z - a.z).forEach(c => c.d());
    dibujarMira(dt); dibujarSwipe();
    particulas.forEach(p => { p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.v -= dt * .5; g.globalAlpha = Math.max(0, p.v); g.fillStyle = p.c; g.fillRect(p.x, p.y, p.r, p.r * .6); });
    g.globalAlpha = 1; particulas = particulas.filter(p => p.v > 0);
    g.restore();
    rafJ = requestAnimationFrame(cuadro);
  }
  nuevoTiro();
  rafJ = requestAnimationFrame(cuadro);
}
function juegoPenales() { abrirJuego(mascota ? `⚽ Penales vs ${mascota.mascota.nombre || "tu mascota"}` : "⚽ Penales"); motorFutbol({ modo: "penal", tiros: 5, juego: "penales", max: 10, pet: petImagen() }); }
function juegoTiroLibre() { abrirJuego("🎯 Tiro libre"); motorFutbol({ modo: "libre", tiros: 5, juego: "tiro_libre", max: 10, fan: petImagen() }); }

// ---------------------------------------------------------------- 🧩 Equipodoku (como el "gatodoku", pero con el escudo de tu equipo)
// Reglas: un escudo por fila, uno por columna y uno por zona de color; dos escudos nunca se tocan (ni en diagonal).
function dokuAzar(semilla) {                       // generador con semilla (el reto del día es igual para todos)
  let s = semilla >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function dokuResolver(N, zonas, max = 2) {
  // cuenta soluciones (hasta "max") con vuelta atrás fila por fila
  let n = 0; const col = new Array(N).fill(false), zon = new Array(N).fill(false), pos = [];
  const rec = (r) => {
    if (n >= max) return;
    if (r === N) { n++; return; }
    for (let c = 0; c < N; c++) {
      const z = zonas[r][c];
      if (col[c] || zon[z]) continue;
      if (r > 0 && Math.abs(pos[r - 1] - c) <= 1) continue;
      col[c] = zon[z] = true; pos[r] = c; rec(r + 1); col[c] = zon[z] = false;
    }
  };
  rec(0); return n;
}
function dokuOtra(N, zonas, sol) {
  // busca una solución distinta de "sol" (o null). Con poda: cada zona sin escudo debe tener alguna casilla posible más abajo.
  const col = new Array(N).fill(false), zon = new Array(N).fill(false), pos = []; let res = null;
  const celdas = Array.from({ length: N }, () => []);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) celdas[zonas[r][c]].push([r, c]);
  const viable = (r) => {
    // filas que faltan = r..N-1; cada zona libre necesita una casilla en esas filas, columna libre y no pegada al último escudo
    for (let z = 0; z < N; z++) {
      if (zon[z]) continue;
      let ok = false;
      for (const [a, b] of celdas[z]) { if (a < r || col[b]) continue; if (a === r && r > 0 && Math.abs(pos[r - 1] - b) <= 1) continue; ok = true; break; }
      if (!ok) return false;
    }
    return true;
  };
  const rec = (r) => {
    if (res) return;
    if (r === N) { if (pos.some((c, i) => c !== sol[i])) res = pos.slice(); return; }
    if (!viable(r)) return;
    for (let c = 0; c < N; c++) {
      const z = zonas[r][c];
      if (col[c] || zon[z] || (r > 0 && Math.abs(pos[r - 1] - c) <= 1)) continue;
      col[c] = zon[z] = true; pos[r] = c; rec(r + 1); col[c] = zon[z] = false; if (res) return;
    }
  };
  rec(0); return res;
}
function dokuConexa(N, zonas, z) {
  let ini = null, total = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (zonas[r][c] === z) { total++; ini = ini || [r, c]; }
  if (!ini) return false;
  const vis = new Set([ini.join()]), cola = [ini];
  while (cola.length) { const [r, c] = cola.pop(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => { const a = r + dr, b = c + dc, k = a + "," + b; if (a >= 0 && b >= 0 && a < N && b < N && zonas[a][b] === z && !vis.has(k)) { vis.add(k); cola.push([a, b]); } }); }
  return vis.size === total;
}
function dokuGenerar(N, azar) {
  for (let intento = 0; intento < 600; intento++) {
    // 1) dónde van los escudos: una permutación sin vecinos
    const pos = [], usadas = new Set();
    const coloca = (r) => {
      if (r === N) return true;
      const ops = [...Array(N).keys()].sort(() => azar() - .5);
      for (const c of ops) { if (usadas.has(c) || (r > 0 && Math.abs(pos[r - 1] - c) <= 1)) continue; pos[r] = c; usadas.add(c); if (coloca(r + 1)) return true; usadas.delete(c); }
      return false;
    };
    if (!coloca(0)) continue;
    // 2) crecer N zonas desde cada escudo (al azar, con tamaños dispares para que haya pistas)
    const zonas = Array.from({ length: N }, () => new Array(N).fill(-1));
    const fronteras = pos.map((c, r) => { zonas[r][c] = r; return [[r, c]]; });
    const peso = pos.map(() => 0.3 + azar() * 1.7);
    let libres = N * N - N;
    while (libres > 0) {
      const z = (() => { let t = peso.reduce((a, b) => a + b, 0) * azar(); for (let i = 0; i < N; i++) { t -= peso[i]; if (t <= 0) return i; } return N - 1; })();
      const f = fronteras[z]; if (!f.length) { peso[z] = 0.0001; if (peso.every(p => p < .001)) break; continue; }
      const [r, c] = f[Math.floor(azar() * f.length)];
      const vec = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dr, dc]) => [r + dr, c + dc]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && zonas[a][b] === -1);
      if (!vec.length) { f.splice(f.findIndex(x => x[0] === r && x[1] === c), 1); continue; }
      const [a, b] = vec[Math.floor(azar() * vec.length)]; zonas[a][b] = z; f.push([a, b]); libres--;
    }
    if (zonas.some(f => f.includes(-1))) continue;
    // 3) mientras haya otra solución, mueve una casilla de esa solución a una zona vecina (sin romper la buena)
    for (let ajuste = 0; ajuste < 400; ajuste++) {
      const otra = dokuOtra(N, zonas, pos);
      if (!otra) return { N, zonas, sol: pos };
      const cand = [];
      otra.forEach((c, r) => {
        if (pos[r] === c) return;                                       // es casilla de la solución buena: no se toca
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => { const a = r + dr, b = c + dc;
          if (a >= 0 && b >= 0 && a < N && b < N && zonas[a][b] !== zonas[r][c]) cand.push([r, c, zonas[a][b]]); });
      });
      let hecho = false;
      for (const [r, c, nz] of cand.sort(() => azar() - .5)) {
        const viejo = zonas[r][c]; zonas[r][c] = nz;
        if (dokuConexa(N, zonas, viejo)) { hecho = true; break; }
        zonas[r][c] = viejo;
      }
      if (!hecho) break;
    }
  }
  return null;
}
const DOKU_COLORES = ["#ff8a80", "#82b1ff", "#ffe066", "#c3a6ff", "#7ff0d4", "#ffb366", "#f2f2f2", "#ff9ccf", "#a8f0b8", "#9fb3c8", "#d7b9a8", "#8be9ff"];
function dokuCancha(tipo) {
  // dibujo de fondo según el deporte de tu equipo (líneas sobre el pasto / duela)
  if (tipo === "nfl") return `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" fill="#2e7d32"/>
    ${Array.from({ length: 10 }, (_, i) => `<rect x="${i * 10}" width="5" height="100" fill="#2a7230"/>`).join("")}
    <rect width="8" height="100" fill="#1b5e20"/><rect x="92" width="8" height="100" fill="#1b5e20"/>
    ${Array.from({ length: 9 }, (_, i) => `<line x1="${8 + (i + 1) * 8.4}" y1="0" x2="${8 + (i + 1) * 8.4}" y2="100" stroke="#fff" stroke-width=".6" opacity=".8"/>`).join("")}
    ${Array.from({ length: 40 }, (_, i) => `<line x1="${8 + i * 2.1}" y1="31" x2="${8 + i * 2.1}" y2="33" stroke="#fff" stroke-width=".3"/><line x1="${8 + i * 2.1}" y1="67" x2="${8 + i * 2.1}" y2="69" stroke="#fff" stroke-width=".3"/>`).join("")}
    <text x="50" y="54" font-size="7" fill="#fff" opacity=".35" text-anchor="middle" font-weight="900">50</text></svg>`;
  if (tipo === "nba") return `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" fill="#d9a066"/>
    ${Array.from({ length: 20 }, (_, i) => `<rect y="${i * 5}" width="100" height="2.5" fill="#cf9558"/>`).join("")}
    <g fill="none" stroke="#fff" stroke-width=".8" opacity=".9"><rect x="2" y="2" width="96" height="96"/><line x1="50" y1="2" x2="50" y2="98"/><circle cx="50" cy="50" r="9"/>
    <rect x="2" y="35" width="19" height="30" fill="#b5651d" fill-opacity=".35"/><rect x="79" y="35" width="19" height="30" fill="#b5651d" fill-opacity=".35"/>
    <path d="M2 10 Q36 50 2 90"/><path d="M98 10 Q64 50 98 90"/></g></svg>`;
  if (tipo === "mlb") return `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" fill="#2e7d32"/>
    ${Array.from({ length: 10 }, (_, i) => `<rect y="${i * 10}" width="100" height="5" fill="#2a7230"/>`).join("")}
    <path d="M50 92 L18 60 L50 28 L82 60 Z" fill="#c68a4c"/><path d="M50 84 L26 60 L50 36 L74 60 Z" fill="#2e7d32"/>
    <g fill="#fff"><rect x="48" y="90" width="4" height="4" transform="rotate(45 50 92)"/><rect x="80" y="58" width="4" height="4"/><rect x="48" y="26" width="4" height="4"/><rect x="16" y="58" width="4" height="4"/></g>
    <circle cx="50" cy="60" r="3" fill="#c68a4c"/><g stroke="#fff" stroke-width=".6"><line x1="50" y1="92" x2="0" y2="42"/><line x1="50" y1="92" x2="100" y2="42"/></g></svg>`;
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" fill="#2e8b47"/>
    ${Array.from({ length: 10 }, (_, i) => `<rect y="${i * 10}" width="100" height="5" fill="#2a7f41"/>`).join("")}
    <g fill="none" stroke="#fff" stroke-width=".7" opacity=".9"><rect x="3" y="3" width="94" height="94"/><line x1="3" y1="50" x2="97" y2="50"/><circle cx="50" cy="50" r="11"/>
    <rect x="25" y="3" width="50" height="16"/><rect x="38" y="3" width="24" height="6"/><rect x="25" y="81" width="50" height="16"/><rect x="38" y="91" width="24" height="6"/>
    <path d="M40 19 Q50 25 60 19"/><path d="M40 81 Q50 75 60 81"/></g><circle cx="50" cy="50" r="1" fill="#fff"/></svg>`;
}
function juegoEquipodoku() {
  abrirJuego("🧩 Equipodoku");
  const a = $("jm-area");
  const fav = perfil && perfil.equipo_fav;
  const tipo = !fav || !fav.ruta ? "soccer" : /nfl|football/.test(fav.ruta) ? "nfl" : /basketball|nba/.test(fav.ruta) ? "nba" : /baseball|mlb/.test(fav.ruta) ? "mlb" : "soccer";
  const escudo = fav && /^https:\/\//.test(fav.logo || "") ? `<img src="${fav.logo}" alt="" draggable="false">` : `<span class="doku-emoji">${{ nfl: "🏈", nba: "🏀", mlb: "⚾" }[tipo] || "⚽"}</span>`;
  const NIVELES = [["Fácil", 6], ["Normal", 8], ["Difícil", 10], ["Experto", 11], ["Leyenda", 12]];
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  let N = 6, juego = null, marcas = null, t0 = 0, timer = null, deshacer = [], diario = false, terminado = false;
  let modo = "esc", ayuda = (() => { try { return localStorage.getItem("doku-ayuda") !== "0"; } catch (e) { return true; } })();
  const menu = () => {
    clearInterval(timer);
    a.innerHTML = `<div class="doku-intro">
      <div class="doku-cancha mini">${dokuCancha(tipo)}<div class="doku-escudo-grande">${escudo}</div></div>
      <p><b>Pon ${fav ? "el escudo de " + admEsc(fav.nombre) : "un escudo"} en el tablero cumpliendo 4 reglas:</b></p>
      <div class="doku-reglas"><div><b>↔️</b>1 por fila</div><div><b>↕️</b>1 por columna</div><div><b>🎨</b>1 por color</div><div><b>🚫</b>No se tocan, ni en diagonal</div></div>
      <p class="hint" style="margin:0">Elige abajo del tablero si tocas para poner <b>escudo</b> o <b>✕</b> (para descartar casillas). Te marco con puntito las casillas que ya no pueden llevar escudo. Empieza por <b>Fácil</b>.</p>
      <button type="button" class="primary btn-grande" data-dia="1">📅 Reto del día · 10×10</button>
      <div class="doku-niveles">${NIVELES.map(([n, t]) => `<button type="button" data-n="${t}">${n}<small>${t}×${t}</small></button>`).join("")}</div>
    </div>`;
    a.querySelectorAll("[data-n]").forEach(b => b.onclick = () => empezar(+b.dataset.n, false));
    a.querySelector("[data-dia]").onclick = () => empezar(10, true);
  };
  const empezar = (n, dia) => {
    N = n; diario = dia; terminado = false;
    a.innerHTML = `<p class="hint" style="text-align:center">🧩 Armando un tablero de ${n}×${n} con una sola solución…${n >= 11 ? " (los grandes tardan unos segundos)" : ""}</p>`;
    setTimeout(() => {
      const semilla = dia ? Number(hoy.replace(/-/g, "")) * 7 + N : Math.floor(Math.random() * 1e9);
      juego = dokuGenerar(N, dokuAzar(semilla)) || dokuGenerar(N, dokuAzar(semilla + 1));
      if (!juego) { a.innerHTML = `<p class="empty">No se pudo armar el tablero, intenta otra vez.</p>`; return; }
      marcas = Array.from({ length: N }, () => new Array(N).fill(0));     // 0 vacío · 1 ✕ · 2 escudo
      deshacer = []; t0 = Date.now(); pintar();
      clearInterval(timer); timer = setInterval(() => { const r = $("doku-reloj"); if (r && !terminado) r.textContent = reloj(); else if (!r) clearInterval(timer); }, 1000);
    }, 30);
  };
  const reloj = () => { const s = Math.floor((Date.now() - t0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const conflictos = () => {
    const mal = new Set(), esc = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (marcas[r][c] === 2) esc.push([r, c]);
    for (let i = 0; i < esc.length; i++) for (let j = i + 1; j < esc.length; j++) {
      const [r1, c1] = esc[i], [r2, c2] = esc[j];
      if (r1 === r2 || c1 === c2 || juego.zonas[r1][c1] === juego.zonas[r2][c2] || (Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1)) { mal.add(r1 + "," + c1); mal.add(r2 + "," + c2); }
    }
    return { mal, n: esc.length };
  };
  const pintar = () => {
    const { mal, n } = conflictos();
    const z = juego.zonas;
    let h = `<div class="doku-top"><span>${diario ? "📅 Reto del día" : NIVELES.find(x => x[1] === N)[0]} · ${N}×${N}</span><b id="doku-reloj">${reloj()}</b><span>${n}/${N} ${fav && fav.logo ? "escudos" : "colocados"}</span></div>
      <div class="doku-cancha" style="--n:${N}">${dokuCancha(tipo)}<div class="doku-grid" role="grid" aria-label="Tablero">`;
    // casillas bloqueadas por los escudos puestos (ayuda) y zonas ya completas
    const bloq = new Set(), zonaOk = new Set();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (marcas[r][c] === 2) {
      zonaOk.add(z[r][c]);
      for (let rr = 0; rr < N; rr++) for (let cc = 0; cc < N; cc++)
        if ((rr === r || cc === c || z[rr][cc] === z[r][c] || (Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1)) && !(rr === r && cc === c)) bloq.add(rr + "," + cc);
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const zz = z[r][c], col = DOKU_COLORES[zz % DOKU_COLORES.length];
      const b = [r > 0 && z[r - 1][c] !== zz || r === 0, c < N - 1 && z[r][c + 1] !== zz, r < N - 1 && z[r + 1][c] !== zz, c > 0 && z[r][c - 1] !== zz];
      const m = marcas[r][c], cls = ["zb-t", "zb-r", "zb-b", "zb-l"].filter((_, i) => b[i]).join(" ");
      const dentro = m === 2 ? escudo : m === 1 ? "<i>✕</i>" : ayuda && bloq.has(r + "," + c) ? '<span class="punto"></span>' : "";
      h += `<button type="button" class="doku-c ${cls}${mal.has(r + "," + c) ? " mal" : ""}${m === 2 ? " esc" : ""}${zonaOk.has(zz) ? " lista" : ""}" data-r="${r}" data-c="${c}" role="gridcell"
        style="--zc:${col};border-width:${b.map(x => x ? "3px" : "1px").join(" ")}" aria-label="Fila ${r + 1}, columna ${c + 1}${m === 2 ? ", escudo" : m === 1 ? ", descartada" : ""}">${dentro}</button>`;
    }
    const icoEsc = fav && /^https:\/\//.test(fav.logo || "") ? `<img src="${fav.logo}" alt="">` : ({ nfl: "🏈", nba: "🏀", mlb: "⚾" }[tipo] || "⚽");
    h += `</div></div>
      <p class="doku-tip" id="doku-tip">${mal.size ? "🔴 Hay escudos que rompen una regla (están en rojo)." : n === 0 ? "Toca una casilla para poner tu primer escudo." : n === N - 1 ? "¡Te falta uno!" : `Llevas ${n} de ${N}. ${ayuda ? "Los puntitos son casillas donde ya no cabe escudo." : ""}`}</p>
      <div class="doku-modo" role="group" aria-label="Qué pone tu toque">
        <button type="button" data-modo="esc" aria-pressed="${modo === "esc"}">${icoEsc} Escudo</button>
        <button type="button" data-modo="x" aria-pressed="${modo === "x"}">✕ Descartar</button>
        <button type="button" class="ayuda" data-a="ayuda" aria-pressed="${ayuda}">${ayuda ? "• Ayuda sí" : "• Ayuda no"}</button>
      </div>
      <div class="doku-acc"><button type="button" data-a="deshacer">↩️ Deshacer</button><button type="button" data-a="limpiar">🧹 Limpiar</button><button type="button" data-a="pista">💡 Pista</button><button type="button" data-a="menu">☰ Niveles</button></div>`;
    a.innerHTML = h;
    a.querySelectorAll(".doku-c").forEach(btn => {
      let largo = null;
      btn.addEventListener("pointerdown", () => { largo = setTimeout(() => { largo = "ya"; tocar(+btn.dataset.r, +btn.dataset.c, true); }, 420); });
      btn.addEventListener("pointerup", () => { if (largo === "ya") { largo = null; return; } clearTimeout(largo); largo = null; tocar(+btn.dataset.r, +btn.dataset.c); });
      btn.addEventListener("pointerleave", () => { if (largo && largo !== "ya") clearTimeout(largo); });
      btn.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tocar(+btn.dataset.r, +btn.dataset.c); } });
    });
    a.querySelectorAll("[data-modo]").forEach(b => b.onclick = () => { modo = b.dataset.modo; pintar(); });
    a.querySelectorAll("[data-a]").forEach(b => b.onclick = () => {
      if (b.dataset.a === "menu") return menu();
      if (b.dataset.a === "ayuda") { ayuda = !ayuda; try { localStorage.setItem("doku-ayuda", ayuda ? "1" : "0"); } catch (e) {} pintar(); return; }
      if (b.dataset.a === "deshacer") { const u = deshacer.pop(); if (u) { marcas[u[0]][u[1]] = u[2]; pintar(); } return; }
      if (b.dataset.a === "limpiar") { deshacer = []; marcas = marcas.map(f => f.map(() => 0)); pintar(); return; }
      if (b.dataset.a === "pista") {
        // pone un escudo correcto que falte (cuesta: la partida da menos premio)
        const r = [...Array(N).keys()].find(i => marcas[i][juego.sol[i]] !== 2);
        if (r === undefined) return;
        for (let c = 0; c < N; c++) if (marcas[r][c] === 2) marcas[r][c] = 0;
        marcas[r][juego.sol[r]] = 2; juego.pistas = (juego.pistas || 0) + 1; pintar(); revisar();
      }
    });
  };
  // toque según el modo elegido (mantener presionado hace lo contrario)
  const tocar = (r, c, contrario) => {
    const m = (contrario ? (modo === "esc" ? "x" : "esc") : modo), act = marcas[r][c];
    if (m === "esc") poner(r, c, act === 2 ? 0 : 2);
    else poner(r, c, act === 1 ? 0 : 1);
  };
  const poner = (r, c, forzar) => {
    if (terminado) return;
    deshacer.push([r, c, marcas[r][c]]); if (deshacer.length > 200) deshacer.shift();
    marcas[r][c] = forzar ?? (marcas[r][c] + 1) % 3;
    if (marcas[r][c] === 2 && navigator.vibrate) navigator.vibrate(8);
    pintar(); revisar();
  };
  const revisar = () => {
    const { mal, n } = conflictos();
    if (n !== N || mal.size) return;
    terminado = true; clearInterval(timer);
    const seg = Math.floor((Date.now() - t0) / 1000), pistas = juego.pistas || 0;
    const puntos = Math.max(1, N - 2 - pistas + (seg < N * 20 ? 1 : 0));
    const cancha = a.querySelector(".doku-cancha"); cancha.classList.add("ganaste");
    a.querySelectorAll(".doku-c.esc").forEach((x, i) => { x.style.animationDelay = i * 90 + "ms"; x.classList.add("salta"); });
    if (navigator.vibrate) navigator.vibrate([20, 50, 20, 50, 40]);
    setTimeout(() => finJuego("equipodoku", puntos, N - 1, `🧩 ${diario ? "Reto del día" : N + "×" + N} resuelto en ${reloj()}${pistas ? ` con ${pistas} pista(s)` : " sin pistas"}.`), 1600);
  };
  menu();
}

// ---- medidor que va y viene (canasta y gol de campo)
function medidor(cont, ancho, velocidad, alParar) {
  const m = el("div", "medidor"), z = el("div", "zona-ok"), ag = el("div", "aguja");
  const ini = 50 - ancho / 2 + (Math.random() * 30 - 15);
  z.style.left = Math.max(2, ini) + "%"; z.style.width = ancho + "%"; m.append(z, ag); cont.append(m);
  let pos = 0, dir = 1, vivo = true;
  const paso = () => { if (!vivo) return; pos += dir * velocidad; if (pos >= 100 || pos <= 0) dir *= -1; pos = Math.max(0, Math.min(100, pos)); ag.style.left = pos + "%"; rafJ = requestAnimationFrame(paso); };
  rafJ = requestAnimationFrame(paso);
  return () => { vivo = false; cancelAnimationFrame(rafJ); const izq = parseFloat(z.style.left); const dentro = pos >= izq && pos <= izq + ancho;
    const centro = Math.abs(pos - (izq + ancho / 2)) / (ancho / 2); return { dentro, centro, pos }; };
}

// ---- 🏀 Canasta
function juegoCanasta() {
  abrirJuego("🏀 Canasta");
  let tiro = 0, enc = 0; const marcas = [];
  const a = $("jm-area");
  const pintar = () => {
    a.innerHTML = ""; $("jm-score").textContent = `🏀 ${enc}/${tiro}`;
    const t = el("div", "tiros"); for (let i = 0; i < 5; i++) t.append(el("span", "", marcas[i] || "⚪")); a.append(t);
    const c = el("div", "cancha");
    c.innerHTML = `<svg viewBox="0 0 300 220"><rect width="300" height="220" fill="#d98c45"/><rect y="170" width="300" height="50" fill="#c27a38"/>
      <rect x="228" y="40" width="8" height="150" fill="#555"/><rect x="200" y="30" width="60" height="44" fill="#fff" stroke="#c0392b" stroke-width="3"/>
      <rect x="216" y="48" width="26" height="18" fill="none" stroke="#c0392b" stroke-width="2"/>
      <ellipse cx="214" cy="78" rx="18" ry="4" fill="none" stroke="#e8571e" stroke-width="4"/>
      <path d="M197 78 L203 98 L225 98 L231 78" fill="none" stroke="rgba(255,255,255,.8)" stroke-width="1.5" stroke-dasharray="3 3"/>
      <circle id="balon" cx="50" cy="160" r="11" fill="#e8571e" stroke="#222" stroke-width="1.5"/></svg>`;
    a.append(c);
    const ancho = Math.max(10, 24 - enc * 3), parar = medidor(a, ancho, 1.6 + enc * .35);
    const bt = el("button", "primary btn-grande", "🏀 ¡Tirar!"); bt.type = "button"; a.append(bt, el("div", "mensaje-j"));
    bt.onclick = () => {
      bt.disabled = true; const r = parar(), dentro = r.dentro;
      const b = c.querySelector("#balon"), fin = dentro ? [214, 90] : r.pos < 50 ? [180, 120] : [250, 60];
      const t0 = performance.now(), dur = 700;
      const vuela = now => { const k = Math.min(1, (now - t0) / dur);
        b.setAttribute("cx", 50 + (fin[0] - 50) * k); b.setAttribute("cy", 160 + (fin[1] - 160) * k - Math.sin(Math.PI * k) * 110);
        if (k < 1) rafJ = requestAnimationFrame(vuela); };
      rafJ = requestAnimationFrame(vuela);
      tiro++; if (dentro) enc++; marcas.push(dentro ? "🏀" : "❌");
      setTimeout(() => { const m = a.querySelector(".mensaje-j"); m.textContent = dentro ? (r.centro < .3 ? "¡Swish!" : "¡Adentro!") : "¡Fallaste!"; m.className = "mensaje-j " + (dentro ? "pos" : "neg"); }, 650);
      setTimeout(() => tiro >= 5 ? finJuego("canasta", enc, 5) : pintar(), 1600);
    };
  };
  pintar();
}

// ---- 🏈 Gol de campo
function juegoGolCampo() {
  abrirJuego("🏈 Gol de campo");
  const yardas = [25, 33, 40, 47, 53]; let i = 0, goles = 0; const marcas = [];
  const a = $("jm-area");
  const pintar = () => {
    a.innerHTML = ""; $("jm-score").textContent = `🏈 ${goles}/${i}`;
    const t = el("div", "tiros"); for (let k = 0; k < 5; k++) t.append(el("span", "", marcas[k] || "⚪")); a.append(t);
    const c = el("div", "cancha");
    c.innerHTML = `<svg viewBox="0 0 300 220"><rect width="300" height="220" fill="#2f8f4e"/>
      ${Array.from({ length: 6 }, (_, k) => `<line x1="0" y1="${110 + k * 22}" x2="300" y2="${110 + k * 22}" stroke="rgba(255,255,255,.35)" stroke-width="2"/>`).join("")}
      <rect x="146" y="40" width="8" height="70" fill="#f2c200"/><rect x="110" y="40" width="80" height="7" fill="#f2c200"/>
      <rect x="110" y="0" width="7" height="45" fill="#f2c200"/><rect x="183" y="0" width="7" height="45" fill="#f2c200"/>
      <ellipse id="balon" cx="150" cy="200" rx="9" ry="13" fill="#7a3e12" stroke="#fff" stroke-width="1.5"/>
      <text x="150" y="215" font-size="12" fill="#fff" text-anchor="middle" font-family="IBM Plex Sans, sans-serif">${yardas[i]} yardas</text></svg>`;
    a.append(c, el("b", "", "1️⃣ Dirección: para la aguja en lo verde"));
    const ancho = Math.max(10, 26 - i * 3.5); let parar = medidor(a, ancho, 1.5 + i * .3), etapa = 1, dir = null;
    const bt = el("button", "primary btn-grande", "🎯 Fijar dirección"); bt.type = "button"; a.append(bt, el("div", "mensaje-j"));
    bt.onclick = () => {
      if (etapa === 1) {
        dir = parar(); etapa = 2; a.querySelector("b").textContent = "2️⃣ Fuerza: entre más a la derecha, más fuerte";
        a.querySelector(".medidor").remove();
        const necesita = 35 + yardas[i];                        // a más yardas, más fuerza
        const m = el("div", "medidor"), z = el("div", "zona-ok"), ag = el("div", "aguja");
        z.style.left = Math.min(necesita, 92) + "%"; z.style.width = (100 - Math.min(necesita, 92)) + "%"; m.append(z, ag);
        a.insertBefore(m, bt);
        let pos = 0, d = 1, vivo = true; const vel = 1.8 + i * .25;
        const paso = () => { if (!vivo) return; pos += d * vel; if (pos >= 100 || pos <= 0) d *= -1; pos = Math.max(0, Math.min(100, pos)); ag.style.left = pos + "%"; rafJ = requestAnimationFrame(paso); };
        rafJ = requestAnimationFrame(paso);
        parar = () => { vivo = false; cancelAnimationFrame(rafJ); return { dentro: pos >= Math.min(necesita, 92), pos }; };
        bt.textContent = "🦶 ¡Patear!";
        return;
      }
      bt.disabled = true; const f = parar(), gol = dir.dentro && f.dentro;
      const b = c.querySelector("#balon"), dx = dir.dentro ? (dir.pos - 50) * .4 : (dir.pos < 50 ? -90 : 90), fy = f.dentro ? 15 : 80;
      const t0 = performance.now();
      const vuela = now => { const k = Math.min(1, (now - t0) / 800);
        b.setAttribute("cx", 150 + dx * k); b.setAttribute("cy", 200 - (200 - fy) * k); b.setAttribute("rx", 9 - 5 * k); b.setAttribute("ry", 13 - 8 * k);
        if (k < 1) rafJ = requestAnimationFrame(vuela); };
      rafJ = requestAnimationFrame(vuela);
      i++; if (gol) goles++; marcas.push(gol ? "✅" : "❌");
      setTimeout(() => { const m = a.querySelector(".mensaje-j"); m.textContent = gol ? "¡ES BUENO!" : !dir.dentro ? "¡Desviado!" : "¡Se quedó corto!"; m.className = "mensaje-j " + (gol ? "pos" : "neg"); }, 800);
      setTimeout(() => i >= 5 ? finJuego("gol_campo", goles, 5) : pintar(), 1800);
    };
  };
  pintar();
}
const JUEGOS = { logos: juegoLogos, penales: juegoPenales, tiro_libre: juegoTiroLibre, equipodoku: juegoEquipodoku, canasta: juegoCanasta, gol_campo: juegoGolCampo };
document.querySelectorAll("[data-juego]").forEach(b => b.addEventListener("click", () => JUEGOS[b.dataset.juego]()));


// ---------------------------------------------------------------- 🐉 LoL Worlds
let lolDatos = null, lolFiltro = "prox", lolTimer = null, lolCanal = null, lolPicks = { picks: [], res: {}, tabla: [] };
const IBAI_EXTRA = { nombre: "📺 Ibai Extra (YouTube)", provider: "youtube-canal", parametro: "UCcUrgGVXA6yQVCjK5FfCHkA" };
const CANALES_FIJOS = [
  { nombre: "LoL Esports (YouTube)", provider: "youtube-canal", parametro: "UCvqRdlKsE5Q8mf8YXbdIJLw" },
  { nombre: "Ibai (Twitch)", provider: "twitch", parametro: "ibai" },
  { nombre: "Riot Games (Twitch)", provider: "twitch", parametro: "riotgames" },
];
function urlStream(c) {
  if (c.provider === "youtube") return `https://www.youtube.com/embed/${encodeURIComponent(c.parametro)}?autoplay=1&mute=1&playsinline=1`;
  if (c.provider === "youtube-canal") return `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(c.parametro)}&autoplay=1&mute=1`;
  return `https://player.twitch.tv/?channel=${encodeURIComponent(c.parametro)}&parent=${location.hostname}&muted=true&autoplay=true`;
}
function ponerStream(c) {
  lolCanal = c;
  const p = $("lol-player"); p.innerHTML = "";
  const f = document.createElement("iframe");
  f.src = urlStream(c); f.title = "Transmisión en vivo: " + c.nombre; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true;
  p.append(f);
  document.querySelectorAll("#lol-canales button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === c.provider + ":" + c.parametro)));
}
$("lol-play").addEventListener("click", () => ponerStream(canalesLol()[0]));
function canalesLol() {
  const oficiales = [];
  (lolDatos?.enVivo || []).forEach(e => (e.streams || []).forEach(s => {
    if (/es|en/i.test(s.idioma) && !oficiales.some(o => o.parametro === s.parametro))
      oficiales.push({ nombre: `${e.liga || "En vivo"} · ${s.provider === "youtube" ? "YouTube" : "Twitch"} ${s.idioma}`, provider: s.provider, parametro: s.parametro });
  }));
  // primero los oficiales en español
  oficiales.sort((a, b) => (/es/i.test(b.nombre) ? 1 : 0) - (/es/i.test(a.nombre) ? 1 : 0));
  return [IBAI_EXTRA, ...oficiales.slice(0, 2), ...CANALES_FIJOS];       // Ibai Extra siempre primero
}
async function cargarLol() {
  clearTimeout(lolTimer);
  try {
    const [r, pk] = await Promise.all([fetch("/api/lol"), api("lol_quiniela").catch(() => null)]);
    lolDatos = await r.json(); if (!r.ok) throw new Error(lolDatos.error);
    if (pk) lolPicks = pk;
    pintarLol();
  }
  catch (e) { if (!lolDatos) { $("lol-lista").innerHTML = ""; $("lol-lista").append(el("p", "empty", e.message || "No se pudo leer LoL Esports.")); } }
  if (vista === "lol" && !document.hidden) lolTimer = setTimeout(cargarLol, 60000);
}
function pintarLol() {
  const vivo = (lolDatos.enVivo || []).length;
  $("lol-punto").hidden = !vivo;
  $("lol-estado-tx").textContent = vivo ? `🔴 Hay ${vivo} partido(s) en vivo ahora. Toca para verlo.` : "Ahorita no hay partido en vivo. Puedes abrir un canal de todos modos.";
  const cc = $("lol-canales"); cc.innerHTML = "";
  canalesLol().forEach(c => { const b = el("button", "", c.nombre); b.type = "button"; b.dataset.k = c.provider + ":" + c.parametro;
    b.setAttribute("aria-pressed", String(!!lolCanal && lolCanal.parametro === c.parametro)); b.onclick = () => ponerStream(c); cc.append(b); });
  // tabla del pick'em
  const tb = $("pickem-tabla"); tb.innerHTML = "";
  if (!(lolPicks.tabla || []).length) tb.append(el("p", "empty", "Nadie ha elegido todavía. ¡Sé el primero!"));
  (lolPicks.tabla || []).forEach((t, i) => { const d = el("div", t.yo ? "yo" : ""); d.append(el("span", "", ["🥇", "🥈", "🥉"][i] || `${i + 1}.`),
    el("span", "", (t.yo ? "Tú" : t.nombre) + ` · ${t.jugados} calificadas`), el("span", "pts", String(t.puntos))); tb.append(d); });
  const misPicks = (lolPicks.picks || []).filter(p => p.mio).length;
  $("pickem-mio").textContent = misPicks ? `· llevas ${misPicks} pick(s)` : "· aún no eliges";
  const cont = $("lol-lista"); cont.innerHTML = "";
  let lista = (lolDatos.eventos || []).filter(e => lolFiltro === "res" ? e.estado === "completed" : e.estado !== "completed");
  if (lolFiltro === "res") lista = lista.reverse();
  if (!lista.length) { cont.append(el("p", "empty", lolFiltro === "res" ? "Todavía no hay resultados." : "No hay más partidos programados.")); return; }
  let dia = null;
  lista.forEach(e => {
    const d = new Date(e.inicio).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
    if (d !== dia) { dia = d; cont.append(el("div", "liga-cab", d)); }
    const c = el("div", "serie" + (e.estado === "inProgress" ? " vivo-s" : ""));
    const eq = el("div", "eqs");
    const lado = (t, otro) => { const x = el("div", e.estado === "completed" ? (t && t.gana ? "gano" : "perdio") : "");
      if (t && okUrl(t.logo)) x.append(imagen(t.logo)); x.append(el("span", "", t ? (t.code !== "TBD" ? t.nombre : "Por definir") : "?")); return x; };
    const mid = el("div", "marc", e.estado === "unstarted" ? "VS" : `${e.a?.juegos ?? 0} – ${e.b?.juegos ?? 0}`);
    eq.append(lado(e.a), mid, lado(e.b)); c.append(eq);
    if (e.prob_a != null) c.append(barra(e.prob_a, null, 1 - e.prob_a, true));
    const info = el("div", "info");
    info.append(el("span", "", e.estado === "inProgress" ? "🔴 EN VIVO" : new Date(e.inicio).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })),
      el("span", "", `${e.fase} · Bo${e.bo}${e.prob_a != null ? ` · Elo ${e.elo_a} vs ${e.elo_b}` : ""}`));
    c.append(info);
    // pick'em
    const ev = "lol:" + e.id, mio = (lolPicks.picks || []).find(p => p.mio && p.evento === ev), res = (lolPicks.res || {})[ev];
    if (e.a && e.b && e.a.code !== "TBD" && e.b.code !== "TBD") {
      const pk = el("div", "pick-lol");
      [["L", e.a], ["V", e.b]].forEach(([k, t]) => {
        const b = el("button", "", (mio && mio.pick === k ? "✓ " : "") + t.nombre); b.type = "button";
        b.setAttribute("aria-pressed", String(!!mio && mio.pick === k));
        if (res && mio && mio.pick === k) b.classList.add(res === k ? "acierto" : "fallo");
        b.disabled = e.estado !== "unstarted";
        b.onclick = async () => {
          pk.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
          try { await api("lol_pick", { id: e.id, pick: k }); if (navigator.vibrate) navigator.vibrate(12);
            lolPicks.picks = (lolPicks.picks || []).filter(p => !(p.mio && p.evento === ev)).concat([{ mio: true, evento: ev, pick: k }]); pintarLol(); }
          catch (err) { estado(err.message || "No se pudo guardar tu pick."); setTimeout(() => estado(""), 4000); }
        };
        pk.append(b);
      });
      c.append(pk);
      const otros = (lolPicks.picks || []).filter(p => !p.mio && p.evento === ev);
      if (otros.length) { const o = el("div", "q-otros"); otros.forEach(p => o.append(el("span", "", `${p.nombre}: ${p.pick ? (p.pick === "L" ? e.a.code : e.b.code) : "🔒"}`))); c.append(o); }
    }
    if (e.estado === "inProgress") { const b = el("button", "primary", "▶ Verlo"); b.type = "button"; b.style.cssText = "justify-self:start;padding:6px 12px;font-size:.85rem";
      b.onclick = () => { ponerStream(canalesLol()[0]); window.scrollTo({ top: 0, behavior: "smooth" }); }; c.append(b); }
    cont.append(c);
  });
}
document.querySelectorAll("[data-lf]").forEach(b => b.addEventListener("click", () => {
  lolFiltro = b.dataset.lf;
  document.querySelectorAll("[data-lf]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  if (lolDatos) pintarLol();
}));


// ---------------------------------------------------------------- 🐾 la mascota reacciona a tus apuestas
function lanzarConfeti() {
  const c = $("confeti"); c.innerHTML = "";
  const colores = ["#ffd200", "#39c08c", "#e0567a", "#5b6cff", "#ff9f43", "#ffffff"];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement("i");
    p.style.cssText = `left:${Math.random() * 100}%;background:${colores[i % colores.length]};animation-duration:${1.6 + Math.random() * 1.6}s;animation-delay:${Math.random() * .6}s;transform:rotate(${Math.random() * 180}deg)`;
    c.append(p);
  }
}
async function reaccionMascota() {
  // apuestas que se cerraron desde la última vez que viste la página
  let visto = 0; try { visto = Number(localStorage.getItem("cierres-vistos")) || 0; } catch (e) {}
  const nuevas = apuestas.filter(b => b.cerrada && b.cerrada > visto && b.resultado !== "nula" && b.resultado !== "pendiente");
  const ult = Math.max(visto, ...apuestas.map(b => b.cerrada || 0));
  try { localStorage.setItem("cierres-vistos", String(ult)); } catch (e) {}
  if (!visto || !nuevas.length) return;                     // la primera vez solo guarda la marca
  if (!mascota) { try { mascota = await api("jugar", { accion: "estado" }); } catch (e) { return; } }
  const g = nuevas.reduce((s, b) => s + ganancia(b), 0), gano = nuevas.some(b => b.resultado === "gana");
  const fav = perfil && perfil.equipo_fav, hex = c => /^#[0-9a-f]{6}$/i.test(c || "") ? c : null;
  const especie = mascota.mascota.especie || "perro";
  $("festejo-pet").innerHTML = animalSVG(especie, gano ? "feliz" : "hambre", (fav && hex(fav.color)) || "#c0392b", (fav && hex(fav.color2)) || "#ffffff");
  const f = $("festejo"); f.className = "festejo " + (gano ? "gana" : "pierde"); f.hidden = false;
  const nombre = mascota.mascota.nombre || "Tu mascota";
  if (gano) {
    $("festejo-tit").textContent = "¡Ganaste! 🎉";
    $("festejo-txt").textContent = `${nombre} está festejando: ${nuevas.filter(b => b.resultado === "gana").length} apuesta(s) ganada(s), ${sign(g)} en total. Lo ganado ya está en su cartera virtual.`;
    lanzarConfeti(); if (navigator.vibrate) navigator.vibrate([30, 60, 30, 60, 60]);
  } else {
    $("festejo-tit").textContent = "Ni modo…";
    $("festejo-txt").textContent = `${nombre} se puso triste: ${nuevas.length} apuesta(s) perdida(s) (${sign(g)}). Mañana hay revancha.`;
    $("confeti").innerHTML = "";
  }
}
$("festejo-ok").addEventListener("click", () => { $("festejo").hidden = true; $("confeti").innerHTML = ""; });

// ---------------------------------------------------------------- 🏅 logros
const LOGROS = {
  torneo_campeon: ["🏆", "Campeón semanal", "Gana el torneo semanal de práctica"],
  primera_ganada: ["🥇", "Primera ganada", "Gana tu primera apuesta"], cinco_ganadas: ["🖐️", "Cinco de cinco", "5 apuestas ganadas"],
  veinte_ganadas: ["💪", "Veterano", "20 apuestas ganadas"], clv_10: ["📏", "Le ganas al cierre", "10 apuestas con CLV positivo"],
  quiniela_5: ["⚽", "Profeta", "5 aciertos en la quiniela"], lol_5: ["🐉", "Analista de LoL", "5 aciertos en el pick'em"],
  reto_ganado: ["⚔️", "Retador", "Gana un reto 1 vs 1"], parlay_practica: ["🎟", "Parlay de práctica", "Gana un parlay de práctica"],
  penales_perfecto: ["🥅", "Pena máxima", "5 de 5 en penales"], canasta_perfecta: ["🏀", "Mano caliente", "5 de 5 en canasta"],
  gol_campo_perfecto: ["🏈", "Pateador estrella", "5 de 5 en gol de campo"], logos_10: ["🛡️", "Enciclopedia", "10 de 10 en logos"],
  primera_compra: ["🛒", "De compras", "Primera compra en la tienda"], millonario: ["💎", "Millonario", "Compra algo de lujo o cambia de mascota"],
  conviene_10: ["🔎", "Cazador de momios", "Captura 10 momios en ¿Conviene?"],
};
let logrosDatos = null;
async function revisarLogros() {
  try {
    logrosDatos = await api("jugar", { accion: "logros" });
    (logrosDatos.nuevos || []).forEach((n, i) => setTimeout(() => {
      const l = LOGROS[n.k]; if (!l) return;
      $("toast-txt").textContent = `🏅 ¡Logro desbloqueado! ${l[0]} ${l[1]}${n.premio ? ` · +$${n.premio} para tu mascota` : ""}`;
      $("toast").hidden = false; $("toast-x").onclick = () => { $("toast").hidden = true; };
      setTimeout(() => { $("toast").hidden = true; }, 5000);
    }, i * 5500));
  } catch (e) {}
}
function pintarLogros(c) {
  const tengo = (logrosDatos && logrosDatos.tengo) || {}, premios = (logrosDatos && logrosDatos.premios) || {};
  c.append(el("h2", "", `🏅 Logros · ${Object.keys(tengo).length} de ${Object.keys(LOGROS).length}`));
  const g = el("div", "logros");
  Object.entries(LOGROS).forEach(([k, [e, n, d]]) => {
    const x = el("div", "logro " + (tengo[k] ? "si" : "no"));
    x.append(el("span", "e", e), el("b", "", n), el("span", "", d), el("span", "hint", tengo[k] ? "✓ " + fecha(Date.parse(tengo[k])) : premios[k] ? `+$${premios[k]}` : ""));
    g.append(x);
  });
  c.append(g);
}

// ---------------------------------------------------------------- 📸 tarjeta semanal para compartir
async function tarjetaSemanal() {
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), hace7 = Date.now() - 7 * 864e5;
  const sem = apuestas.filter(b => b.cerrada && b.cerrada > hace7 && b.resultado !== "pendiente");
  const gan = sem.filter(b => b.resultado === "gana").length, per = sem.filter(b => b.resultado === "pierde").length;
  const neto = sem.reduce((s, b) => s + ganancia(b), 0), apostado = sem.reduce((s, b) => s + b.monto, 0);
  const mejor = sem.filter(b => b.resultado === "gana").sort((a, b) => ganancia(b) - ganancia(a))[0];
  const clvs = sem.filter(b => b.clv != null), clv = clvs.length ? clvs.reduce((s, b) => s + b.clv, 0) / clvs.length : null;
  const fav = perfil && perfil.equipo_fav, hex = c => /^#[0-9a-f]{6}$/i.test(c || "") ? c : null;
  const c1 = (fav && hex(fav.color)) || "#1d7a52";
  const fondo = x.createLinearGradient(0, 0, W, H); fondo.addColorStop(0, c1); fondo.addColorStop(1, "#0b1210");
  x.fillStyle = fondo; x.fillRect(0, 0, W, H);
  x.fillStyle = "rgba(255,255,255,.06)"; for (let i = 0; i < W; i += 90) x.fillRect(i, 0, 45, H);
  x.fillStyle = "#fff"; x.textAlign = "left";
  x.font = "700 64px 'Barlow Condensed', Arial Narrow, sans-serif"; x.fillText("MI SEMANA DE APUESTAS", 70, 130);
  x.font = "500 34px 'IBM Plex Sans', sans-serif"; x.globalAlpha = .8;
  const f1 = new Date(hace7).toLocaleDateString("es-MX", { day: "numeric", month: "short" }), f2 = new Date().toLocaleDateString("es-MX", { day: "numeric", month: "short" });
  x.fillText(`${f1} – ${f2}`, 70, 182); x.globalAlpha = 1;
  const caja = (cx, cy, w, h, tit, val, color) => {
    x.fillStyle = "rgba(0,0,0,.28)"; x.beginPath(); x.roundRect(cx, cy, w, h, 28); x.fill();
    x.fillStyle = "rgba(255,255,255,.75)"; x.font = "600 30px 'IBM Plex Sans', sans-serif"; x.fillText(tit, cx + 34, cy + 56);
    x.fillStyle = color || "#fff"; x.font = "700 92px 'Barlow Condensed', Arial Narrow, sans-serif"; x.fillText(val, cx + 34, cy + 150);
  };
  caja(70, 240, 450, 190, "RÉCORD", `${gan}–${per}`);
  caja(560, 240, 450, 190, "NETO", (neto >= 0 ? "+$" : "-$") + Math.abs(neto).toFixed(2), neto >= 0 ? "#8ff0bf" : "#ffa596");
  caja(70, 460, 450, 190, "ROI", apostado ? `${(neto / apostado * 100).toFixed(1)}%` : "—");
  caja(560, 460, 450, 190, "CLV", clv == null ? "—" : `${clv > 0 ? "+" : ""}${(clv * 100).toFixed(1)}%`, clv > 0 ? "#8ff0bf" : "#fff");
  x.fillStyle = "rgba(0,0,0,.28)"; x.beginPath(); x.roundRect(70, 680, 940, 150, 28); x.fill();
  x.fillStyle = "rgba(255,255,255,.75)"; x.font = "600 30px 'IBM Plex Sans', sans-serif"; x.fillText("🏆 MEJOR APUESTA", 104, 735);
  x.fillStyle = "#fff"; x.font = "600 40px 'IBM Plex Sans', sans-serif";
  x.fillText(mejor ? `${mejor.seleccion.slice(0, 32)}  +$${ganancia(mejor).toFixed(2)}` : "Esta semana no hubo ganadas", 104, 795);
  // la mascota
  try {
    if (!mascota) mascota = await api("jugar", { accion: "estado" });
    const svg = animalSVG(mascota.mascota.especie || "perro", estadoMascota(mascota), c1, (fav && hex(fav.color2)) || "#ffffff");
    const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await new Promise((ok, mal) => { img.onload = ok; img.onerror = mal; });
    x.drawImage(img, 330, 850, 420, 420);
    x.fillStyle = "#fff"; x.textAlign = "center"; x.font = "700 44px 'Barlow Condensed', Arial Narrow, sans-serif";
    x.fillText((mascota.mascota.nombre || "Momio").toUpperCase(), W / 2, 1300);
  } catch (e) {}
  x.textAlign = "right"; x.globalAlpha = .7; x.font = "500 26px 'IBM Plex Sans', sans-serif"; x.fillStyle = "#fff"; x.fillText("Bitácora de Apuestas", W - 50, H - 30);
  const blob = await new Promise(ok => cv.toBlob(ok, "image/png"));
  const file = new File([blob], "mi-semana.png", { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Mi semana de apuestas" }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "mi-semana.png"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$("tarjeta-btn").addEventListener("click", async () => {
  $("tarjeta-btn").disabled = true; estado("Armando tu tarjeta…");
  try { await tarjetaSemanal(); estado(""); } catch (e) { estado("No se pudo crear la imagen."); }
  $("tarjeta-btn").disabled = false;
});

// ---------------------------------------------------------------- 🎨 Mi diseño (se guarda en tu cuenta)
const TEMA_BASE = { estilo: "clasico", preset: "original", acento: null, modo: "auto", fondo: { tipo: "ninguno" }, fuerza: 35, letra: "normal", esquinas: "redondas",
  favs: [], ocultos: [], inicio: null, inicioOcultas: [] };
let tema = { ...TEMA_BASE };
let hayTemaLocal = false;
try { const guardado = JSON.parse(localStorage.getItem("mi-tema")); hayTemaLocal = Boolean(guardado); tema = { ...TEMA_BASE, ...(guardado || {}) }; } catch (e) {}
// Nexo Liquid es la experiencia de partida para quien no tenía diseño guardado (ver app/experiencia.js)
decidirExperiencia({ hayTemaLocal });
const COLORES = ["#39c08c", "#0d7a57", "#1e88e5", "#5b6cff", "#8e44ad", "#e0567a", "#e53935", "#ff7a00", "#f2c200", "#00bcd4", "#795548", "#607d8b"];
// Estilos listos. Las claves guardadas en cuentas existentes se conservan; editorial y minimal son nuevas.
// pv = colores de la vista previa (fondo, superficie, texto, acento).
const PRESETS = {
  original: { n: "Nexo Original", d: "Grafito y menta", acento: null, modo: "auto", fondo: { tipo: "ninguno" }, pv: ["#0B1220", "#141C2B", "#EAF0F6", "#33D1A0"] },
  editorial: { n: "Editorial histórico", d: "Papel claro y tinta", acento: "#2156E0", modo: "claro", fondo: { tipo: "ninguno" }, pv: ["#F2F4F7", "#FFFFFF", "#0B1220", "#2156E0"] },
  estadio: { n: "Estadio", d: "Foto de tu estadio de fondo", acento: null, modo: "oscuro", fondo: { tipo: "club" }, fuerza: 40, pv: ["#0E1B2C", "#16263B", "#EAF0F6", "#33D1A0"], foto: true },
  minimal: { n: "Minimal", d: "Sin color, solo lo esencial", acento: "#5B6B82", modo: "auto", fondo: { tipo: "ninguno" }, pv: ["#F6F8FB", "#FFFFFF", "#141C2B", "#5B6B82"] },
  neon: { n: "Neón", d: "Noche y verde eléctrico", acento: "#39ff14", modo: "oscuro", fondo: { tipo: "degradado" }, fuerza: 45, pv: ["#0A0D1A", "#121733", "#EAF0F6", "#39FF14"] },
  equipo: { n: "Mi equipo", d: "Colores y escudo de tu club", acento: null, modo: "oscuro", fondo: { tipo: "escudo" }, fuerza: 30, pv: ["var(--h3,#0B1220)", "var(--h1,#1B2537)", "#FFFFFF", "var(--h2,#33D1A0)"] },
  clasico: { n: "Clásico", d: "El verde de la primera versión", acento: "#0d7a57", modo: "claro", fondo: { tipo: "ninguno" }, pv: ["#EEF2EF", "#FFFFFF", "#10251B", "#0D7A57"] },
  retro: { n: "Retro", d: "Papel cálido y naranja", acento: "#e07a2b", modo: "claro", fondo: { tipo: "degradado" }, fuerza: 30, pv: ["#F3E3C3", "#FBF3E2", "#2B1D0E", "#E07A2B"] },
};
const ESTILOS = { clasico: { barra: null }, libreta: { barra: "#F6F8FB" }, estadio: { barra: "#081B33" }, estampas: { barra: "#2D5BD3" } };
let guardarTimer = null;
let temaSincronizado = { ...TEMA_BASE };
let colaTema = Promise.resolve();
let experienciaAnterior = null, revisionExperiencia = 0, guardadosExperiencia = 0;
let colaExperiencia = Promise.resolve();
function guardarExperienciaEnCuenta() {
  const aviso = $("ds-experiencia-estado");
  const valor = experienciaParaCuenta();
  if (!perfil?.experiencia_sincronizable || !valor) {
    aviso.textContent = "Guardado en este dispositivo.";
    return;
  }
  const generacion = sesionGeneracion, revision = revisionExperiencia;
  aviso.textContent = "Sincronizando…";
  guardadosExperiencia++;
  colaExperiencia = colaExperiencia.then(async () => {
    if (generacion !== sesionGeneracion) return;
    try {
      const respuesta = await api("experiencia", { experiencia:valor });
      if (generacion === sesionGeneracion && revision === revisionExperiencia) {
        perfil.experiencia_visual = respuesta.experiencia_visual;
        aviso.textContent = "Guardado en tu cuenta.";
      }
    } catch {
      if (generacion === sesionGeneracion && revision === revisionExperiencia) aviso.textContent = "Guardado en este dispositivo. La sincronización falló.";
    }
  }).finally(() => guardadosExperiencia--);
}

function cambiarPreferenciaVisual(cambio, sincronizar = true) {
  revisionExperiencia++;
  guardarExperiencia(cambio);
  aplicarDiseno();
  pintarExperiencia();
  if (sincronizar) guardarExperienciaEnCuenta();
}

function seleccionarExperiencia(id) {
  const anterior = leerExperiencia().experiencia;
  if (anterior === id) return;
  experienciaAnterior = anterior;
  revisionExperiencia++;
  elegirExperiencia(id);
  aplicarDiseno();
  guardarExperienciaEnCuenta();
  pintarDiseno();
}
function guardarTema() {
  try { localStorage.setItem("mi-tema", JSON.stringify(tema)); } catch (e) {}
  clearTimeout(guardarTimer);
  const generacion = sesionGeneracion;
  const version = structuredClone(tema);
  guardarTimer = setTimeout(() => {
    colaTema = colaTema.then(async () => {
      if (generacion !== sesionGeneracion || !token) return;
      const personal = Array.isArray(perfil?.capacidades_personales);
      const aviso = $("ds-guardado");
      if (personal && !perfil.capacidades_personales.includes("tema")) {
        aviso.textContent = "Guardado en este dispositivo. La sincronización aún está deshabilitada.";
        return;
      }
      const cambio = personal ? themePatch(temaSincronizado, version) : version;
      if (!Object.keys(cambio).length) return;
      try {
        await api("tema", { tema: cambio });
        if (generacion !== sesionGeneracion) return;
        temaSincronizado = { ...temaSincronizado, ...cambio };
        aviso.textContent = "Guardado en tu cuenta.";
      } catch (e) {
        if (generacion === sesionGeneracion) aviso.textContent = "No se pudo sincronizar. Tu diseño quedó en este dispositivo.";
      }
    });
  }, 700);
}
function aplicarDiseno() {
  const raiz = document.documentElement, b = document.body;
  // modo claro / oscuro
  if (tema.modo === "claro") raiz.dataset.theme = "light"; else if (tema.modo === "oscuro") raiz.dataset.theme = "dark"; else delete raiz.dataset.theme;
  // estilo de la app: libreta / estadio / estampas traen sus propios colores, letras y fondo
  const usarEstilo = leerExperiencia().experiencia === "propia";
  const estilo = usarEstilo && ESTILOS[tema.estilo] ? tema.estilo : "clasico";
  if (estilo === "clasico") delete raiz.dataset.estilo; else { raiz.dataset.estilo = estilo; raiz.dataset.theme = estilo === "estadio" ? "dark" : "light"; }
  const tono = tonoForzado(tema.modo);
  if (tono) raiz.dataset.theme = tono;
  // color principal (si eligió uno, gana sobre el del equipo favorito)
  aplicarTema();
  aplicarExperiencia({ tema, intensidad: perfil?.equipo_fav?.intensidad, oscuro: oscuro() });
  if (estilo !== "clasico") {
    ["--accent", "--accent-ink", "--win"].forEach(v => raiz.style.removeProperty(v));
    document.querySelector('meta[name="theme-color"]').content = ESTILOS[estilo].barra;
  }
  if (estilo === "clasico" && tema.acento && /^#[0-9a-f]{6}$/i.test(tema.acento)) {
    const { accent, ink } = accessibleAccent(tema.acento, oscuro());
    raiz.style.setProperty("--accent", accent);
    raiz.style.setProperty("--accent-ink", ink);
    if (!(perfil && perfil.equipo_fav)) {
      const base = luz(tema.acento) <= .2 ? tema.acento : mezclar(tema.acento, "#000000", .5);
      raiz.style.setProperty("--h1", mezclar(base, "#ffffff", .08)); raiz.style.setProperty("--h2", mezclar(base, "#000000", .3)); raiz.style.setProperty("--h3", mezclar(base, "#000000", .6));
    }
  }
  raiz.style.fontSize = { chica: "14px", normal: "", grande: "17px" }[tema.letra] || "";
  b.classList.toggle("cuadradas", tema.esquinas === "cuadradas");
  // fondo
  const f = $("fondo-pag"), fo = tema.fondo || { tipo: "ninguno" }, cred = $("credito-fondo");
  f.className = "fondo-pag"; f.style.backgroundImage = ""; cred.hidden = true;
  b.classList.remove("con-fondo");
  raiz.style.setProperty("--fondo-fuerza", (tema.fuerza || 35) / 100);
  if (fo.tipo === "degradado") { f.style.backgroundImage = "radial-gradient(90% 60% at 80% 0%, var(--accent), transparent 70%), radial-gradient(70% 60% at 0% 100%, var(--h1, #5b6cff), transparent 70%)"; b.classList.add("con-fondo"); }
  else if (fo.tipo === "escudo") { b.classList.add("con-equipo"); }
  else if ((fo.tipo === "club" || fo.tipo === "galeria") && fo.foto && /^https:\/\//.test(fo.foto)) {
    f.style.backgroundImage = `linear-gradient(rgba(0,0,0,.25), rgba(0,0,0,.55)), url("${fo.foto.replace(/"/g, "")}")`; f.classList.add("foto"); b.classList.add("con-fondo");
    cred.textContent = `🏟️ ${fo.nombre || "Estadio"} · ${fo.credito || ""}`; cred.hidden = false;
  }
  if (fo.tipo !== "escudo" && !(perfil && perfil.equipo_fav)) b.classList.remove("con-equipo");
  pintarMenuFavs();
}
// menú: favoritos arriba y secciones ocultas
function pintarMenuFavs() {
  const favs = (tema.favs || []).filter(v => Object.hasOwn(SECCIONES,v)
    && (v !== "admin" || window.__dueno) && (!guestAccount || guestCanOpen(v))
    && !(document.documentElement.dataset.consultaV1 === "1" && rutasArchivadas.has(v))), cont = $("menu-favs");
  cont.innerHTML = "";
  favs.forEach(v => {
    const orig = document.querySelector(`#menu-items > .menu-item[data-v="${v}"]`); if (!orig) return;
    const c = orig.cloneNode(true); c.classList.add("fav-copia");
    c.removeAttribute("id");
    c.querySelectorAll("[id]").forEach(item=>item.removeAttribute("id"));
    c.addEventListener("click", () => { irA(v); setTimeout(cerrarMenu, 120); });
    if (v === vista) c.setAttribute("aria-current", "page");
    cont.append(c);
  });
  $("grupo-favs").hidden = !favs.length;
  document.querySelectorAll("#menu-items > .menu-item[data-v]").forEach(it => {
    it.hidden=(tema.ocultos||[]).includes(it.dataset.v) || (it.id==="menu-admin" && !window.__dueno)
      || (guestAccount && !guestCanOpen(it.dataset.v));
  });
}
let estadiosDatos = null;
async function cargarEstadios() {
  const fav = perfil && perfil.equipo_fav;
  const q = fav && fav.ruta && fav.id ? `&ruta=${encodeURIComponent(fav.ruta)}&id=${encodeURIComponent(fav.id)}` : "";
  try { const r = await fetch("/api/deportes?op=estadios" + q); estadiosDatos = await r.json(); } catch (e) { estadiosDatos = { galeria: [] }; }
  return estadiosDatos;
}
async function elegirFondo(tipo) {
  tema.preset = "propio";
  if (tipo === "club") {
    if (!(perfil && perfil.equipo_fav)) { estado("Primero elige tu equipo favorito en ⭐ Mi equipo."); setTimeout(() => estado(""), 4000); return; }
    const d = estadiosDatos || await cargarEstadios();
    if (!d.club || !d.club.foto) { estado("No encontré foto del estadio de tu equipo; elige uno de la galería."); setTimeout(() => estado(""), 4000); tipo = "galeria"; }
    else tema.fondo = { tipo: "club", foto: d.club.foto, nombre: d.club.nombre, credito: d.club.credito };
  }
  if (tipo !== "club") tema.fondo = tipo === "galeria" ? (tema.fondo.tipo === "galeria" ? tema.fondo : { tipo: "galeria" }) : { tipo };
  aplicarDiseno(); guardarTema(); pintarDiseno();
}
// Efectos visuales y luz del equipo (solo en este dispositivo: ver app/experiencia.js)
const NOTA_FX = {
  ligero: "Controles sólidos, sin desenfoque ni luz de fondo: es la opción que menos batería usa.",
  equilibrado: "Cristal con desenfoque moderado y luz ambiental.",
  completo: "Todo el material Liquid, incluida la refracción del borde en los navegadores que la admiten.",
  medida: "Personalizado. Combina los efectos que prefieras.",
};
const DIRECCIONES = [
  ["liquid", "Nexo Liquid", "Cristal, refracción y luz graduable"],
  ["obsidian", "Nexo Obsidian", "Fotografía protagonista y grafito ahumado"],
  ["nexo-editorial", "Nexo Editorial", "Fotografía a página completa, papel cálido y tinta"],
  ["atmosphere", "Nexo Atmosphere", "Portadas inmersivas y la luz de tu equipo"],
];
for (const [id, nombre, detalle] of DIRECCIONES) {
  const boton = el("button", "preset nx-direccion");
  boton.type = "button";
  boton.dataset.direccion = id;
  const muestra = el("span", "nx-mini");
  muestra.setAttribute("aria-hidden", "true");
  for (const parte of ["foto", "titular", "seccion", "nav"]) muestra.append(el("i", "nx-mini-" + parte));
  const texto = el("span", "pv-txt");
  texto.append(el("b", "", nombre), el("small", "", detalle));
  boton.append(muestra, texto);
  boton.onclick = () => seleccionarExperiencia(id);
  // La tarjeta se mantiene montada para conservar el foco al aplicar el estilo.
  $("ds-direcciones").append(boton);
}
$("ds-experiencia-restaurar").onclick = () => {
  if (!experienciaAnterior) return;
  const anterior = experienciaAnterior;
  seleccionarExperiencia(anterior);
  experienciaAnterior = null;
  pintarExperiencia();
};
function pintarExperiencia() {
  const x = leerExperiencia();
  document.querySelectorAll("#ds-direcciones [data-direccion]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.direccion === x.experiencia)));
  $("ds-experiencia-restaurar").hidden = !experienciaAnterior;
  $("ds-material").value = x.material;
  $("ds-material").onchange = e => cambiarPreferenciaVisual({ material:e.currentTarget.value });
  const sincronizable = Boolean(perfil?.experiencia_sincronizable);
  $("ds-efectos-cuenta").hidden = !sincronizable;
  $("ds-sincronizar-efectos").checked = x.sincronizarEfectos === true;
  $("ds-sincronizar-efectos").disabled = x.origen !== "usuario";
  $("ds-sincronizar-efectos").onchange = e => cambiarPreferenciaVisual({ sincronizarEfectos:e.currentTarget.checked });
  $("ds-experiencia-alcance").textContent = sincronizable
    ? "La experiencia elegida, el material y la luz se guardan en tu cuenta. Los efectos se ajustan por dispositivo."
    : "La experiencia, el material, los efectos y la luz se guardan en este dispositivo.";
  document.querySelectorAll("#ds-fx [data-fx]").forEach(b => {
    b.setAttribute("aria-pressed", String(x.nivel === b.dataset.fx));
    b.onclick = () => cambiarPreferenciaVisual({ nivel:b.dataset.fx, fx:NIVELES[b.dataset.fx] }, x.sincronizarEfectos === true);
  });
  document.querySelectorAll("#ds-fx-ajustes [data-fx-k]").forEach(i => {
    const k = i.dataset.fxK;
    i.checked = Boolean(x.fx[k]);
    i.disabled = k === "desenfoque" && !x.fx.transparencia;
    i.onchange = () => cambiarPreferenciaVisual({ nivel:"medida", fx:{ [k]:i.checked } }, x.sincronizarEfectos === true);
  });
  $("ds-fx-nota").textContent = NOTA_FX[x.nivel] || "";
  const actual = document.documentElement.dataset.ambiente;
  document.querySelectorAll("#ds-ambiente [data-amb]").forEach(b => {
    b.setAttribute("aria-pressed", String(actual === b.dataset.amb));
    b.onclick = () => {
      const cambio = { ambiente: b.dataset.amb };
      // elegir una intensidad con la iluminación apagada la vuelve a encender
      if (b.dataset.amb !== "off" && !x.fx.iluminacion) Object.assign(cambio, { nivel: "medida", fx: { iluminacion: true } });
      cambiarPreferenciaVisual(cambio);
    };
  });
  $("ds-ambiente-nota").textContent = perfil?.equipo_fav
    ? "La luz de tu equipo tiñe el fondo y los controles de cristal; nunca los textos ni el contenido."
    : "Sin equipo favorito, la luz usa los colores de Nexo. Elige tu equipo en Mi equipo.";
}
async function pintarDiseno() {
  const historico = leerExperiencia().experiencia === "propia";
  // estilo de la app
  document.querySelectorAll("#ds-estilos [data-estilo]").forEach(b => {
    b.setAttribute("aria-pressed", String(historico && (tema.estilo || "clasico") === b.dataset.estilo));
    b.onclick = () => { tema.estilo = b.dataset.estilo; seleccionarExperiencia("propia"); aplicarDiseno(); guardarTema(); pintarDiseno(); };
  });
  pintarExperiencia();
  // estilos listos
  const pr = $("ds-presets"); pr.innerHTML = "";
  Object.entries(PRESETS).forEach(([k, p]) => {
    const b = el("button", "preset"); b.type = "button"; b.setAttribute("aria-pressed", String(historico && tema.preset === k));
    // vista previa real en miniatura: barra, ficha de marcador y líneas de texto con los colores del estilo
    const [bg, sup, fg, acc] = p.pv, pv = el("span", "pv" + (p.foto ? " pv-foto" : "")); pv.setAttribute("aria-hidden", "true");
    pv.style.cssText = `--pv-bg:${bg};--pv-sup:${sup};--pv-fg:${fg};--pv-acc:${acc}`;
    pv.append(el("i", "pv-barra"), el("i", "pv-ficha"), el("i", "pv-linea"), el("i", "pv-linea corta"), el("i", "pv-boton"));
    const tx = el("span", "pv-txt"); tx.append(el("b", "", p.n), el("small", "", p.d));
    b.append(pv, tx);
    b.onclick = async () => {
      tema = { ...tema, preset: k, acento: p.acento, modo: p.modo, fuerza: p.fuerza || 35 };
      if (p.fondo.tipo === "club") { await elegirFondo("club"); tema.preset = k; } else tema.fondo = { ...p.fondo };
      tema.estilo = "clasico";
      seleccionarExperiencia("propia");
      aplicarDiseno(); guardarTema(); pintarDiseno();
    };
    pr.append(b);
  });
  const propio = el("button", "preset");
  propio.type = "button";
  propio.setAttribute("aria-pressed", String(historico && tema.preset === "propio"));
  propio.append(el("b", "", "Personalizado"));
  propio.onclick = () => {
    tema = { ...tema, estilo:"clasico", preset:"propio" };
    seleccionarExperiencia("propia"); aplicarDiseno(); guardarTema(); pintarDiseno();
  };
  pr.append(propio);
  // colores
  const sw = $("ds-colores"); sw.innerHTML = "";
  const auto = el("button", "sw-equipo"); auto.append(iconoSvg("escudo")); auto.type = "button"; auto.title = "Color de mi equipo"; auto.setAttribute("aria-label", "Color de mi equipo"); auto.style.background = "var(--bg)";
  auto.setAttribute("aria-pressed", String(!tema.acento)); auto.onclick = () => { tema.acento = null; tema.preset = "propio"; aplicarDiseno(); guardarTema(); pintarDiseno(); };
  sw.append(auto);
  COLORES.forEach(c => { const b = el("button"); b.type = "button"; b.style.background = c; b.setAttribute("aria-label", "Color " + c);
    b.setAttribute("aria-pressed", String((tema.acento || "").toLowerCase() === c)); b.onclick = () => { tema.acento = c; tema.preset = "propio"; aplicarDiseno(); guardarTema(); pintarDiseno(); }; sw.append(b); });
  const libre = el("input"); libre.type = "color"; libre.value = tema.acento || "#39c08c"; libre.setAttribute("aria-label", "Otro color");
  libre.oninput = () => { tema.acento = libre.value; tema.preset = "propio"; aplicarDiseno(); guardarTema(); }; sw.append(libre);
  // modo, letra, esquinas
  const direccion = leerExperiencia().experiencia;
  const tonoFijo = ["obsidian", "nexo-editorial"].includes(direccion);
  $("ds-modo-fijo").hidden = !tonoFijo;
  $("ds-modo-fijo").textContent = direccion === "obsidian" ? "Obsidian usa su tono oscuro. Tu modo preferido se conserva." : "Nexo Editorial usa su tono claro. Tu modo preferido se conserva.";
  document.querySelectorAll("#ds-modo [data-m]").forEach(b => { b.setAttribute("aria-selected", String(b.dataset.m === tema.modo));
    b.disabled = tonoFijo;
    b.onclick = () => { tema.modo = b.dataset.m; aplicarDiseno(); guardarTema(); pintarDiseno(); }; });
  document.querySelectorAll("#ds-letra [data-l]").forEach(b => { b.setAttribute("aria-selected", String(b.dataset.l === tema.letra));
    b.onclick = () => { tema.letra = b.dataset.l; aplicarDiseno(); guardarTema(); pintarDiseno(); }; });
  document.querySelectorAll("#ds-esquinas [data-e]").forEach(b => { b.setAttribute("aria-selected", String(b.dataset.e === tema.esquinas));
    b.onclick = () => { tema.esquinas = b.dataset.e; aplicarDiseno(); guardarTema(); pintarDiseno(); }; });
  // fondo
  const fc = $("ds-fondo"); fc.innerHTML = "";
  [["ninguno", "Liso"], ["degradado", "🌈 Degradado"], ["escudo", "🛡️ Escudo de mi equipo"], ["club", "🏟️ Estadio de mi club"], ["galeria", "🌍 Estadios famosos"]].forEach(([k, n]) => {
    const b = el("button", "", n); b.type = "button"; b.setAttribute("aria-pressed", String((tema.fondo || {}).tipo === k)); b.onclick = () => elegirFondo(k); fc.append(b);
  });
  $("ds-fuerza").value = tema.fuerza || 35;
  $("ds-fuerza-w").hidden = !["degradado", "club", "galeria"].includes((tema.fondo || {}).tipo);
  const es = $("ds-estadios"); es.hidden = (tema.fondo || {}).tipo !== "galeria";
  if (!es.hidden) {
    es.innerHTML = ""; es.append(el("p", "hint", "Cargando estadios…"));
    const d = estadiosDatos || await cargarEstadios(); es.innerHTML = "";
    const lista = [...(d.club && d.club.foto ? [{ ...d.club, pedido: "⭐ " + d.club.nombre }] : []), ...(d.galeria || [])];
    lista.forEach(e => { const b = el("button", "estadio"); b.type = "button"; b.setAttribute("aria-pressed", String(tema.fondo.foto === e.foto));
      const im = el("img"); im.src = e.foto; im.alt = e.nombre; im.loading = "lazy"; b.append(im, el("span", "", e.pedido || e.nombre));
      b.onclick = () => { tema.fondo = { tipo: "galeria", foto: e.foto, nombre: e.nombre, credito: e.credito }; aplicarDiseno(); guardarTema(); pintarDiseno(); };
      es.append(b); });
    if (!lista.length) es.append(el("p", "empty", "No se pudieron cargar los estadios."));
  }
  // menú
  const mm = $("ds-menu"); mm.innerHTML = "";
  Object.entries(SECCIONES).forEach(([v, [ico, n]]) => {
    if (resolveRoute(v, SECCIONES, yo?.dueno) !== v) return;
    const fijo = ["inicio", "diseno"].includes(v), oculto = (tema.ocultos || []).includes(v), fav = (tema.favs || []).includes(v);
    const r = el("div", "menu-ed" + (oculto ? " off" : "")); r.append(el("span", "", `${ico} ${n}`));
    const bf = el("button", "", "⭐"); bf.type = "button"; bf.setAttribute("aria-pressed", String(fav)); bf.setAttribute("aria-label", "Favorito: " + n);
    bf.onclick = () => { tema.favs = fav ? tema.favs.filter(x => x !== v) : [...(tema.favs || []), v]; aplicarDiseno(); guardarTema(); pintarDiseno(); };
    const bo = el("button", "", oculto ? "🙈" : "👁"); bo.type = "button"; bo.disabled = fijo; bo.setAttribute("aria-label", (oculto ? "Mostrar " : "Ocultar ") + n);
    bo.onclick = () => { tema.ocultos = oculto ? tema.ocultos.filter(x => x !== v) : [...(tema.ocultos || []), v]; aplicarDiseno(); guardarTema(); pintarDiseno(); };
    r.append(bf, bo); mm.append(r);
  });
}
$("ds-fuerza").addEventListener("input", () => { tema.fuerza = Number($("ds-fuerza").value); aplicarDiseno(); guardarTema(); });
$("ds-reset").addEventListener("click", () => { tema = { ...TEMA_BASE, inicio: tema.inicio, inicioOcultas: tema.inicioOcultas }; aplicarDiseno(); guardarTema(); pintarDiseno(); });

// ---------------------------------------------------------------- 🏠 Inicio (tarjetas que puedes mover y ocultar)
const TARJETAS = { hoy: "Marcadores", equipo: "Mi equipo", noticias: "Portada", actividad: "Comunidad", laboratorio: "Laboratorio", banca: "Mi registro", pendientes: "Pendientes", racha: "Mi rendimiento", senales: "Datos del mercado" };
const TARJETA_ICONO = { hoy: "envivo", equipo: "escudo", noticias: "noticias", actividad: "comunidad", laboratorio: "laboratorio", banca: "bitacora", pendientes: "reloj", racha: "barras", senales: "grafica" };
let editandoInicio = false;
function ordenInicio() { return orderedCards(TARJETAS, tema, true); }
function guardarTarjetas(orden, ocultas) {
  tema.inicio = orden;
  tema.inicioOcultas = ocultas;
  guardarTema();
  pintarInicio();
}
function botonIcono(icono, etiqueta, cls = "nx-icon-btn") {
  const b = el("button", cls); b.type = "button"; b.setAttribute("aria-label", etiqueta); b.title = etiqueta; b.append(iconoSvg(icono)); return b;
}
$("ini-editar").addEventListener("click", () => {
  editandoInicio = !editandoInicio;
  $("ini-editar").replaceChildren(iconoSvg(editandoInicio ? "check" : "ajustes"), editandoInicio ? "Listo" : "Editar inicio");
  $("ini-editar").setAttribute("aria-pressed", String(editandoInicio));
  pintarInicio();
});
async function pintarInicio() {
  const cont = $("inicio"); cont.innerHTML = "";
  cont.classList.toggle("editando", editandoInicio);
  const ahora = new Date(), hora = ahora.getHours();
  $("ini-dia").textContent = ahora.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
  $("ini-fecha").textContent = `${hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches"}${perfil && perfil.nombre ? ", " + perfil.nombre : ""}.`;
  const orden = ordenInicio().filter(key=>!guestAccount || ["hoy","equipo","noticias","laboratorio"].includes(key));
  const ocultas = orden.filter(key => hiddenCard(key, tema));
  pintarPortada(!ocultas.includes("noticias"));
  orden.forEach((k, i) => {
    if (!editandoInicio && ocultas.includes(k)) return;
    const t = el("section", "tarjeta ini-mod ini-" + k + (k === "banca" ? " hero-ini" : "") + (ocultas.includes(k) ? " oculta" : "")); t.dataset.k = k;
    t.style.setProperty("--i", String(i));
    const h = el("h3", "nx-h"); h.append(TARJETAS[k]); t.append(h);
    if (editandoInicio) {
      const bar = el("div", "editar-bar");
      [["arriba", -1, "Subir"], ["abajo", 1, "Bajar"]].forEach(([ic, d, txt]) => { const b = botonIcono(ic, `${txt} ${TARJETAS[k]}`); b.disabled = (d < 0 && i === 0) || (d > 0 && i === orden.length - 1);
        b.onclick = () => { const o = ordenInicio(); [o[i], o[i + d]] = [o[i + d], o[i]]; guardarTarjetas(o, ocultas); }; bar.append(b); });
      const oculta = ocultas.includes(k), ver = botonIcono(oculta ? "oculto" : "ojo", `${oculta ? "Mostrar" : "Ocultar"} ${TARJETAS[k]}`);
      ver.setAttribute("aria-pressed", String(!oculta));
      ver.onclick = () => { guardarTarjetas(orden, oculta ? ocultas.filter(x => x !== k) : [...ocultas, k]); };
      bar.append(ver); t.append(bar);
      if (oculta) h.append(el("span", "nx-plate", "Oculto"));
    }
    const cuerpo = el("div", "ini-cuerpo"); t.append(cuerpo); cont.append(t);
    if (editandoInicio) { cuerpo.append(el("p", "hint", "Usa las flechas para cambiar el orden y el ojo para mostrar u ocultar este módulo.")); return; }
    cuerpo.append(el("div", "nx-skel ini-skel"));
    Promise.resolve().then(() => { cuerpo.querySelector(".ini-skel")?.remove(); return RENDER_INI[k](cuerpo, h); }).catch(() => {
      cuerpo.replaceChildren(estadoNexo("alerta", "No se pudo cargar", "La fuente no respondió. Se vuelve a intentar al actualizar.", () => pintarInicio()));
    });
  });
}
// Portada del Inicio: la foto de la nota principal real va detrás de la cabecera. Sin nota con foto
// (o con Noticias oculto) queda la atmósfera del equipo o de la marca; nunca se inventa contenido.
const notaPortada = noticias => noticias.find(n => okUrl(n.link) && okUrl(n.imagen)) || null;
let portadaGen = 0;
async function pintarPortada(conNoticias) {
  const gen = ++portadaGen, cab = $("ini-portada"), foto = $("ini-foto"), nota = $("ini-portada-nota");
  let n = null;
  if (conNoticias) { try { n = notaPortada((await sportsData("/api/noticias", 30 * 60000)).noticias || []); } catch (e) {} }
  if (gen !== portadaGen) return;
  cab.classList.toggle("con-foto", Boolean(n));
  const im = n ? imagen(n.imagen) : null;
  if (im) { im.loading = "eager"; im.fetchPriority = "high"; im.addEventListener("error", () => cab.classList.remove("con-foto")); }
  foto.replaceChildren(...(im ? [im] : []));
  nota.hidden = !n; nota.replaceChildren();
  if (!n) return;
  const a = el("a", "", n.titulo); a.href = n.link; a.target = "_blank"; a.rel = "noopener noreferrer";
  const meta = [n.liga, n.publicada ? hace(Date.parse(n.publicada)) : ""].filter(Boolean).join(" · ");
  nota.append(el("span", "nx-plate", "Destacada"), a);
  if (meta) nota.append(el("small", "", meta));
}
// Estado vacío o de error con ícono, título y acción opcional de reintento
function estadoNexo(icono, titulo, texto, reintentar) {
  const c = el("div", "nx-estado"), b = el("b"); b.append(iconoSvg(icono), titulo); c.append(b);
  if (texto) c.append(el("span", "", texto));
  if (reintentar) { const r = el("button", "", "Reintentar"); r.type = "button"; r.onclick = reintentar; c.append(r); }
  return c;
}
const irBtn = (h, txt, v) => { const b = el("button", "nx-h-acc", txt); b.type = "button"; b.append(iconoSvg("chevron")); b.onclick = () => irA(v); h.append(b); };
const horaCorta = t => new Date(t).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
// Placa de estado del partido: en vivo (naranja), programado (azul) o final (contorno). Texto + color, nunca solo color.
function placaPartido(p) {
  if (p.estado === "in") { const s = el("span", "nx-plate vivo"); s.append(el("i", "punto-vivo"), "En vivo · " + (p.detalle || "")); return s; }
  if (p.estado === "post") return el("span", "nx-plate final", "Final");
  return el("span", "nx-plate prox", horaCorta(p.inicio));
}
// Ficha compacta de marcador (franja de Inicio y acceso sin cuenta)
function fichaMarcador(p, onclick) {
  const f = el(onclick ? "button" : "div", "ini-fila nexo-match nx-score" + (p.estado === "in" ? " en-vivo" : p.estado === "post" ? " final" : " prox"));
  if (onclick) { f.type = "button"; f.onclick = onclick; f.setAttribute("aria-label", `${p.visita.nombre} contra ${p.local.nombre}. ${p.estado === "in" ? "En vivo " + (p.detalle || "") + ", " + p.visita.marcador + " a " + p.local.marcador : p.estado === "post" ? "Final, " + p.visita.marcador + " a " + p.local.marcador : "Empieza a las " + horaCorta(p.inicio)}`); }
  const top = el("span", "nx-score-top"); top.append(placaPartido(p), el("small", "", p.liga || "")); f.append(top);
  [p.visita, p.local].forEach(t => {
    const fila = el("span", "nx-score-eq" + (p.estado === "post" ? (t.ganador ? " gano" : " perdio") : ""));
    fila.append(okUrl(t.logo) ? imagen(t.logo) : el("span", "nx-escudo-vacio", (t.nombre || "?").trim()[0] || "?"), el("span", "n", t.nombre),
      el("b", "num", p.estado === "pre" ? "" : String(t.marcador ?? "")));
    f.append(fila);
  });
  return f;
}
const RENDER_INI = {
  banca(c, h) {
    const bot = bancaBotActual(), en = apuestas.filter(b => b.cartera === "bot" && b.resultado === "pendiente").reduce((s, b) => s + b.monto, 0);
    const g = el("div", "ini-banca"), a = el("div"), n = el("div");
    a.append(el("small", "", "Registro guiado"), el("b", "num", fmt(bot)), el("small", "", en ? `${fmt(en)} en juego` : "Nada en juego"));
    const gn = gananciaNormal(); n.append(el("small", "", "Registro libre"), el("b", clase(gn), sign(gn)), el("small", "", (movs.libre && (movs.libre.depositado || movs.libre.retirado)) ? `Saldo ${fmt(saldoNormal())}` : "Resultado acumulado"));
    g.append(a, n); c.append(g); irBtn(h, "Bitácora", "bot");
  },
  pendientes(c, h) {
    irBtn(h, "Todas", "bot");
    const p = apuestas.filter(b => b.resultado === "pendiente").sort((a, b) => b.creada - a.creada);
    if (!p.length) { c.append(el("p", "hint", "Sin registros pendientes.")); return; }
    p.slice(0, 4).forEach(b => { const f = el("div", "ini-fila"), x = el("span", "sel-logo"); if (b.logo) x.append(imagen(b.logo));
      x.append(el("span", "", `${b.seleccion} ${aAmericano(b.cuota)}`)); f.append(x, el("b", "num", fmt(b.monto))); c.append(f); });
    if (p.length > 4) c.append(el("p", "hint", `y ${p.length - 4} más`));
  },
  async senales(c, h) {
    irBtn(h, "Comparar", "conviene");
    if (Date.now() - senalesCargadas > 120000) { try { senalesDatos = await api("senales"); senalesCargadas = Date.now(); } catch (e) {} }
    const ops = senalesDatos.filter(p => Date.parse(p.inicio) > Date.now())
      .flatMap(p => (p.mercados.h2h || []).map(o => ({ ...o, partido: p.partido, deporte: p.deporte, inicio: p.inicio }))).sort((a, b) => b.prob - a.prob).slice(0, 3);
    if (!ops.length) { c.append(el("p", "hint", "Sin datos de mercado vigentes. El escaneo corre a las 7:00 y 18:00.")); return; }
    ops.forEach(o => { const f = el("div", "ini-fila"); f.append(el("span", "", `${o.seleccion} · ${(o.prob * 100).toFixed(0)}%`), el("b", "num", aAmericano(o.minima) + " o mejor")); c.append(f); });
  },
  async equipo(c, h) {
    const fav = perfil && perfil.equipo_fav;
    if (!fav || !fav.ruta) {
      c.classList.add("ini-vacio");
      c.append(el("p", "", "Elige tu equipo y Nexo tomará sus colores, te mostrará su forma reciente y su próximo partido."));
      const b = el("button", "primary", "Elegir mi equipo"); b.type = "button"; b.onclick = () => irA("equipo"); c.append(b); return;
    }
    irBtn(h, "Su página", "equipo");
    const query = new URLSearchParams({ op: "equipo", ruta: fav.ruta, id: fav.id });
    const d = await sportsData("/api/deportes?" + query, 5 * 60000);
    const banda = el("div", "ini-eq-banda");
    if (okUrl(fav.logo)) banda.append(imagen(fav.logo, "ini-eq-escudo"));
    const nom = el("div"); nom.append(el("b", "", fav.nombre || d.nombre || "Mi equipo"));
    if (d.posicion) nom.append(el("small", "", `${d.posicion.pos}° de ${d.posicion.total} · ${d.posicion.pts ?? (d.posicion.g + "-" + d.posicion.p)} pts`));
    else if (d.record) nom.append(el("small", "", d.record));
    banda.append(nom); c.append(banda);
    const ult = (d.ultimos || []).slice(0, 5).reverse();
    if (ult.length) {
      const fo = el("div", "forma"); fo.setAttribute("aria-label", "Forma reciente: " + ult.map(u => ({ G: "ganó", E: "empató", P: "perdió" }[u.res] || u.res)).join(", "));
      ult.forEach(u => { const x = el("span", u.res, u.res); x.title = `${u.rival || ""}`; fo.append(x); });
      const w = el("div", "ini-eq-forma"); w.append(el("small", "", "Últimos 5"), fo); c.append(w);
    }
    const p = (d.proximos || [])[0];
    if (p) { const f = el("div", "ini-fila ini-eq-prox"), x = el("span", "sel-logo"); if (okUrl(p.logo)) x.append(imagen(p.logo));
      x.append(el("span", "", `${p.local ? "vs" : "en casa de"} ${p.rival}`)); f.append(el("small", "", "Próximo"), x, el("span", "nx-plate prox", cuando(p.fecha))); c.append(f); }
    if (!p && !d.posicion && !ult.length) c.append(el("p", "hint", "No hay información reciente del equipo."));
  },
  async hoy(c, h) {
    irBtn(h, "Todos", "hoy");
    const { partidos = [] } = await sportsData("/api/hoy?fecha=" + fechaDia(0), 45000);
    const lista = relevantGames(partidos, perfil?.equipo_fav);
    const vivos = partidos.filter(p => p.estado === "in").length;
    if (vivos) { const v = el("span", "nx-plate vivo"); v.append(el("i", "punto-vivo"), `${vivos} en vivo`); h.insertBefore(v, h.querySelector(".nx-h-acc")); }
    if (!lista.length) { c.append(estadoNexo("calendario", "Sin partidos hoy", "No hay partidos de tus ligas en este día. Revisa mañana en Deportes.")); return; }
    const franja = el("div", "nx-franja"); franja.setAttribute("role", "list");
    lista.forEach(p => { const f = fichaMarcador(p, () => { abrirModalFicha("Partido"); abrirFicha(p.ruta, p.id); }); f.setAttribute("role", "listitem"); franja.append(f); });
    c.append(franja);
  },
  async noticias(c, h) {
    irBtn(h, "Más noticias", "hoy");
    const { noticias = [] } = await sportsData("/api/noticias", 30 * 60000);
    const portada = notaPortada(noticias);
    const articles = noticias.filter(item => okUrl(item.link) && item !== portada).slice(0, 5);
    if (!articles.length) { c.append(estadoNexo("noticias", "Sin noticias recientes", "La portada se llena con las notas de las últimas 24 horas de tus ligas.")); return; }
    articles.forEach((item, n) => {
      // Toda la nota es clicable: el enlace del título se estira sobre la tarjeta (::after)
      const nota = el("article", n === 0 ? "ini-nota lider" : "ini-nota");
      if (n === 0 && okUrl(item.imagen)) { const fig = el("span", "ini-nota-img"); fig.append(imagen(item.imagen)); nota.append(fig); nota.classList.add("con-img"); }
      if (n > 0) nota.append(el("span", "ini-nota-n num", String(n + 1).padStart(2, "0")));
      const t = el("div", "ini-nota-txt"), a = el("a", "", item.titulo);
      a.href = item.link; a.target = "_blank"; a.rel = "noopener noreferrer";
      t.append(a);
      const meta = [item.liga, item.publicada ? hace(Date.parse(item.publicada)) : ""].filter(Boolean).join(" · ");
      if (meta) t.append(el("small", "", meta));
      nota.append(t); c.append(nota);
    });
  },
  async actividad(c, h) {
    irBtn(h, "Abrir", "comunidad");
    c.classList.add("nexo-activity");
    await cargarAvatares();
    const feed = await api("feed");
    const posts = feed.filter(post => !post.historia).sort((a, b) => Date.parse(b.creada) - Date.parse(a.creada)).slice(0, 3);
    if (!posts.length) { c.append(estadoNexo("comunidad", "Todavía no hay publicaciones", "Sé la primera persona en compartir un análisis.")); return; }
    for (const post of posts) {
      const fila = el("button", "ini-post"); fila.type = "button"; fila.onclick = () => irA("comunidad");
      const av = el("span", "avatar"); ponerCara(av, avatares[authorUid(post)], post.autor);
      const cuerpo = el("span", "ini-post-c"), quien = el("span", "ini-post-q");
      quien.append(el("b", "", post.mio ? "Tú" : post.autor), el("small", "", hace(Date.parse(post.creada))));
      cuerpo.append(quien, el("p", "", post.texto?.slice(0, 160) || (post.foto ? "Compartió una foto." : "Compartió una publicación.")));
      fila.append(av, cuerpo); c.append(fila);
    }
  },
  laboratorio(c, h) {
    irBtn(h, "Entrar", "laboratorio");
    c.append(el("p", "ini-lab-txt", "Modelos, simulaciones y sorteos puestos a prueba con datos reales. Probabilidades, no certezas."));
    const g = el("div", "ini-lab");
    [["melate", "esfera", "Melate", "Teorías contra el azar"], ["progol", "balon", "Progol", "Probabilidad estimada por partido"],
     ["guru", "grafica", "Modelos", "Dixon-Coles · Elo · xG"], ["duelo", "barras", "Evaluación", "Modelo frente a mercado"]].forEach(([v, ic, t, s]) => {
      const a = el("a", "ini-lab-it"); a.href = "#" + v; a.append(iconoSvg(ic)); const tx = el("span"); tx.append(el("b", "", t), el("small", "", s)); a.append(tx); g.append(a);
    });
    c.append(g);
  },
  racha(c, h) {
    irBtn(h, "Historial", "resultados");
    const cer = apuestas.filter(b => b.resultado !== "pendiente").sort((a, b) => (b.cerrada || b.creada) - (a.cerrada || a.creada)).slice(0, 10).reverse();
    if (!cer.length) { c.append(el("p", "hint", "Todavía no hay registros cerrados.")); return; }
    const r = el("div", "racha"); r.setAttribute("aria-label", "Últimos resultados, del más antiguo al más reciente");
    cer.forEach(b => { const x = el("span", { gana: "g", pierde: "p", nula: "e" }[b.resultado], { gana: "G", pierde: "P", nula: "N" }[b.resultado]); x.title = { gana: "Ganada", pierde: "Perdida", nula: "Nula" }[b.resultado]; r.append(x); }); c.append(r);
    const cl = apuestas.filter(b => b.clv != null);
    if (cl.length) c.append(el("p", "hint", `CLV promedio ${((cl.reduce((s, b) => s + b.clv, 0) / cl.length) * 100).toFixed(1)}% en ${cl.length} registros`));
  },
};

// ---------------------------------------------------------------- 📊 Tablas de posiciones
const LIGAS_TABLA = [["soccer/mex.1", "Liga MX"], ["soccer/eng.1", "Premier"], ["soccer/esp.1", "LaLiga"], ["soccer/ita.1", "Serie A"],
  ["soccer/ger.1", "Bundesliga"], ["soccer/fra.1", "Ligue 1"], ["soccer/uefa.champions", "Champions"], ["football/nfl", "NFL"], ["basketball/nba", "NBA"], ["baseball/mlb", "MLB"]];
let ligaTabla = null;
async function cargarTablas() {
  const fav = perfil && perfil.equipo_fav;
  if (!ligaTabla) ligaTabla = fav && LIGAS_TABLA.some(l => l[0] === fav.ruta) ? fav.ruta : "soccer/mex.1";
  const ch = $("tb-ligas"); ch.innerHTML = "";
  LIGAS_TABLA.forEach(([r, n]) => { const b = el("button", "", n); b.type = "button"; b.setAttribute("aria-pressed", String(r === ligaTabla));
    b.onclick = () => { ligaTabla = r; cargarTablas(); }; ch.append(b); });
  const cont = $("tb-cont"); cont.innerHTML = ""; cont.append(el("p", "hint", "Cargando tabla…"));
  try {
    const d = await (await fetch("/api/deportes?op=tabla&ruta=" + encodeURIComponent(ligaTabla))).json();
    cont.innerHTML = "";
    const futbol = ligaTabla.startsWith("soccer");
    (d.grupos || []).forEach(g => {
      if ((d.grupos || []).length > 1 || g.nombre) cont.append(el("div", "liga-cab", g.nombre));
      const t = el("table", "tabla-pos"), th = el("tr");
      (futbol ? ["#", "Equipo", "PJ", "G", "E", "P", "DIF", "PTS"] : ["#", "Equipo", "G", "P", "%", "Racha"]).forEach(x => th.append(el("th", "", x)));
      t.append(th);
      g.filas.forEach(f => {
        const tr = el("tr", fav && String(fav.id) === String(f.id) && fav.ruta === ligaTabla ? "mio" : "");
        const pos = el("td"); if (f.color) { const m = el("span", "pos-mark"); m.style.background = f.color; pos.append(m); } pos.append(String(f.pos || ""));
        const eq = el("td", "eq"); if (okUrl(f.logo)) eq.append(imagen(f.logo)); eq.append(el("span", "", f.nombre));
        tr.append(pos, eq);
        (futbol ? [f.pj, f.g, f.e, f.p, f.dif] : [f.g, f.p, f.pct, f.racha]).forEach(v => tr.append(el("td", "", v ?? "")));
        if (futbol) tr.append(el("td", "pts", f.pts ?? ""));
        tr.onclick = () => abrirEquipo(ligaTabla, f.id);
        t.append(tr);
      });
      cont.append(t);
    });
    (d.lideres || []).forEach(l => {
      cont.append(el("h2", "", l.cat === "Goleadores" ? "⚽ Goleadores" : "🅰️ Asistencias"));
      const r = el("div", "rk"); l.jugadores.forEach((j, i) => { const x = el("div"), n = el("span", "", j.n);
        n.append(el("small", "", j.equipo)); x.append(el("span", "", ["🥇", "🥈", "🥉"][i] || `${i + 1}.`), n, el("b", "num", String(j.valor))); r.append(x); });
      cont.append(r);
    });
    if (!(d.grupos || []).length) cont.append(el("p", "empty", "Esta liga no tiene tabla ahorita (fuera de temporada)."));
  } catch (e) { cont.innerHTML = ""; cont.append(el("p", "empty", "No se pudo cargar la tabla.")); }
}

// ---------------------------------------------------------------- ficha del partido y página de equipo (ventana)
let fichaTimer = null;
function abrirModalFicha(tit) {
  $("fc-tit").textContent = tit; $("fc-area").innerHTML = ""; $("fc-area").append(el("p", "hint", "Cargando…"));
  const ficha = $("ficha"), estabaOculta = ficha.hidden;
  ficha.hidden = false; document.body.style.overflow = "hidden";
  if (estabaOculta) expandirDesdeMarcador(ficha);
}
// Transición conectada: la ficha se abre desde el marcador compacto que se tocó (recorte que crece; sin mover el texto)
function expandirDesdeMarcador(panel) {
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches || !animacionesActivas() || !panel.animate;
  const origen = ultimoToque && Date.now() - ultimoToque.t < 1500 && ultimoToque.el?.closest?.(".juego, .nx-score, .ini-mod [role=listitem], [role=listitem]");
  if (quieto || !origen) return;
  const r = origen.getBoundingClientRect(), p = panel.getBoundingClientRect();
  if (!r.width || !p.width) return;
  const desde = `inset(${Math.max(0, r.top - p.top)}px ${Math.max(0, p.right - r.right)}px ${Math.max(0, p.bottom - r.bottom)}px ${Math.max(0, r.left - p.left)}px round 18px)`;
  panel.animate([{ clipPath: desde, opacity: .7 }, { clipPath: "inset(0px 0px 0px 0px round 0px)", opacity: 1 }], { duration: 380, easing: "cubic-bezier(.2,.9,.2,1)" });
}
$("fc-x").addEventListener("click", () => { clearTimeout(fichaTimer); $("ficha").hidden = true; document.body.style.overflow = ""; });
async function abrirFicha(ruta, id, sub = "resumen") {
  if (!ruta || !id) return;
  clearTimeout(fichaTimer);
  if ($("ficha").hidden) abrirModalFicha("Partido");
  let d;
  try { const r = await fetch(`/api/deportes?op=partido&ruta=${encodeURIComponent(ruta)}&id=${encodeURIComponent(id)}`); d = await r.json(); if (!r.ok) throw new Error(d.error); }
  catch (e) { $("fc-area").innerHTML = ""; $("fc-area").append(el("p", "empty", e.message || "No se pudo cargar el partido.")); return; }
  const a = $("fc-area"); a.innerHTML = "";
  const loc = d.equipos.find(e => e.lado === "home") || d.equipos[0] || {}, vis = d.equipos.find(e => e.lado === "away") || d.equipos[1] || {};
  $("fc-tit").textContent = vis.corto && loc.corto ? `${vis.corto} vs ${loc.corto}` : d.liga || "Partido";
  const m = el("div", "fc-marc"), lado = t => { const x = el("div"); if (okUrl(t.logo)) x.append(imagen(t.logo)); x.append(el("span", "", t.nombre || "")); return x; };
  const mid = el("div"); mid.append(el("div", "num", d.estado === "pre" ? "VS" : `${vis.marcador ?? ""} – ${loc.marcador ?? ""}`), el("small", d.estado === "in" ? "vivo" : "", d.detalle));
  m.append(lado(vis), mid, lado(loc)); a.append(m);
  if (d.estadio) a.append(el("p", "hint", `${d.estadio}${d.ciudad ? ", " + d.ciudad : ""}`));
  // ¿tengo apuesta en este partido?
  apuestas.filter(b => b.logo && [loc.logo, vis.logo].some(l => l && llaveLogo(l) === llaveLogo(b.logo))).slice(0, 3)
    .forEach(b => a.append(el("div", "tu-apuesta", `Tu apuesta: ${b.seleccion} ${aAmericano(b.cuota)} · ${fmt(b.monto)} · ${b.resultado === "pendiente" ? "en juego" : b.resultado === "gana" ? "ganó" : b.resultado === "pierde" ? "perdió" : "nula"}`)));
  const tabs = el("div", "seg seg3"), cont = el("div", "section");
  const subs = [["resumen", "Resumen"], ["stats", "Estadísticas"], [d.alineaciones.length ? "alin" : "lideres", d.alineaciones.length ? "Alineaciones" : "Líderes"]];
  subs.forEach(([k, n]) => { const b = el("button", "", n); b.type = "button"; b.setAttribute("aria-selected", String(k === sub)); b.onclick = () => { sub = k; pintarSub(); tabs.querySelectorAll("button").forEach(x => x.setAttribute("aria-selected", String(x === b))); }; tabs.append(b); });
  a.append(tabs, cont);
  const pintarSub = () => {
    cont.innerHTML = "";
    if (sub === "resumen") {
      if (!d.eventos.length) { cont.append(el("p", "empty", d.estado === "pre" ? "El partido no ha empezado." : "Sin eventos todavía.")); return; }
      const tl = el("div", "timeline");
      d.eventos.forEach(e => { const der = String(e.equipo) === String(loc.id);
        const ico = e.gol ? (/own/i.test(e.tipo) ? "🔄⚽" : "⚽") : /red/i.test(e.tipo) ? "🟥" : /yellow/i.test(e.tipo) ? "🟨" : /subst/i.test(e.tipo) ? "🔁" : "•";
        const r = el("div", "ev" + (der ? " der" : "") + (e.gol ? " gol" : "")), t = el("div", "txt");
        t.append(el("b", "", e.jugador || e.texto), el("small", "", (e.marcador ? e.marcador + " · " : "") + (e.detalle || "").slice(0, 110)));
        const icoUS = /nfl/.test(ruta) ? "🏈" : /nba/.test(ruta) ? "🏀" : /mlb/.test(ruta) ? "⚾" : null;
        r.append(el("span", "min", e.min), el("span", "ico", icoUS || ico), t); tl.append(r); });
      cont.append(tl);
    } else if (sub === "stats") {
      if (!d.stats.length) { cont.append(el("p", "empty", "Sin estadísticas todavía.")); return; }
      d.stats.forEach(s => { const va = s.valores[vis.id], vl = s.valores[loc.id], na = parseFloat(va) || 0, nl = parseFloat(vl) || 0, tot = na + nl || 1;
        const x = el("div", "stat"), n = el("div", "n"); n.append(el("b", "", va), el("span", "", s.nombre), el("b", "", vl));
        const b = el("div", "b"), i1 = el("i"), i2 = el("i"); i1.style.width = (na / tot * 100) + "%"; i2.style.width = (nl / tot * 100) + "%"; b.append(i1, i2);
        x.append(n, b); cont.append(x); });
    } else if (sub === "alin") {
      const g = el("div", "alin");
      [vis, loc].forEach(t => { const r = d.alineaciones.find(x => String(x.equipo) === String(t.id)); const c = el("div");
        c.append(el("b", "", `${t.corto || t.nombre}${r && r.formacion ? " · " + r.formacion : ""}`));
        (r ? r.titulares : []).forEach(p => { const f = el("span"); f.append(el("span", "num", p.num || ""), ` ${p.n}`); c.append(f); });
        if (r && r.suplentes.length) { c.append(el("small", "hint", "Entraron:")); r.suplentes.forEach(p => c.append(el("span", "", `🔁 ${p.n}`))); }
        if (!r) c.append(el("span", "hint", "Sin alineación todavía.")); g.append(c); });
      cont.append(g);
    } else {
      if (!d.lideres.length) { cont.append(el("p", "empty", "Sin líderes todavía.")); return; }
      d.lideres.forEach(l => { const t = d.equipos.find(e => String(e.id) === String(l.equipo)) || {}; cont.append(el("div", "liga-cab", t.nombre || ""));
        l.cats.forEach(c => { const f = el("div", "ini-fila"); f.append(el("span", "", `${c.cat}: ${c.jugador || "—"}`), el("b", "num", c.valor || "")); cont.append(f); }); });
    }
  };
  pintarSub();
  if (d.estado === "in" && !$("ficha").hidden) fichaTimer = setTimeout(() => { if (!$("ficha").hidden) abrirFicha(ruta, id, sub); }, 30000);
}
async function paginaEquipo(cont, ruta, id, enModal) {
  cont.innerHTML = ""; cont.append(el("p", "hint", "Cargando…"));
  let d;
  try { d = await (await fetch(`/api/deportes?op=equipo&ruta=${encodeURIComponent(ruta)}&id=${encodeURIComponent(id)}`)).json(); } catch (e) { cont.innerHTML = ""; cont.append(el("p", "empty", "No se pudo cargar.")); return; }
  cont.innerHTML = "";
  if (enModal) $("fc-tit").textContent = d.nombre || "Equipo";
  const cab = el("div", "eq-cab"); if (okUrl(d.logo)) cab.append(imagen(d.logo)); else cab.append(el("span"));
  const t = el("div"); t.append(el("b", "", d.nombre || ""), el("small", "", [d.record && `Récord ${d.record}`, d.posicion && `${d.posicion.pos}° de ${d.posicion.total}${d.posicion.pts ? " · " + d.posicion.pts + " pts" : ""}`].filter(Boolean).join(" · ")));
  cab.append(t); cont.append(cab);
  if ((d.ultimos || []).length) { cont.append(el("h2", "", "📈 Forma (últimos)")); const f = el("div", "forma"); d.ultimos.slice(0, 6).reverse().forEach(u => f.append(el("span", u.res, u.res))); cont.append(f); }
  const lista = (tit, ps, jugado) => { if (!ps.length) return; cont.append(el("h2", "", tit));
    ps.forEach(p => { const r = el("div", "pt-fila"); r.append(okUrl(p.logo) ? imagen(p.logo) : el("span")); const x = el("div");
      x.append(el("b", "", `${p.local ? "vs" : "@"} ${p.rival}`), el("small", "", `${cuando(p.fecha)}${p.estadio ? " · " + p.estadio : ""}`));
      r.append(x, el("b", "num " + (p.res === "G" ? "pos" : p.res === "P" ? "neg" : ""), jugado ? `${p.mio}-${p.suyo}` : ""));
      r.onclick = () => { if (!enModal) abrirModalFicha("Partido"); abrirFicha(ruta, p.id); }; cont.append(r); }); };
  lista("⏭️ Próximos partidos", d.proximos || [], false);
  lista("🕑 Últimos resultados", d.ultimos || [], true);
  if ((d.noticias || []).length) { cont.append(el("h2", "", "📰 Noticias"));
    d.noticias.filter(n => /^https:\/\//.test(n.link || "")).forEach(n => { const a = el("a", "nota"); a.href = n.link; a.target = "_blank"; a.rel = "noopener noreferrer";
      a.append(n.imagen && /^https:\/\//.test(n.imagen) ? imagen(n.imagen) : el("span", "sin-img", "📰")); const x = el("div"); x.append(el("b", "", n.titulo), el("small", "", n.fecha ? hace(Date.parse(n.fecha)) : "")); a.append(x); cont.append(a); }); }
}
function abrirEquipo(ruta, id) { abrirModalFicha("Equipo"); paginaEquipo($("fc-area"), ruta, id, true); }

// ---------------------------------------------------------------- 📷 llenar la apuesta con la foto del boleto (se lee en tu celular)
let tesseract = null;
// ===== LECTOR DE BOLETOS (inicio)
function boletoLeer(txt) {
  const T = String(txt || "").replace(/[“”"'`’|]/g, " ").replace(/[—–]/g, "-");
  const num = (s) => { if (!s) return null; s = s.replace(/\s/g, ""); if (/,\d{2}$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(/,/g, ""); const n = Number(s); return isFinite(n) ? n : null; };
  const aDec = (m) => { if (!m) return null; m = m.replace(/\s/g, "").replace(",", "."); if (/^[+-]\d{3,5}$/.test(m)) { const n = Number(m); return n > 0 ? 1 + n / 100 : 1 + 100 / -n; } const d = Number(m); return d > 1 && d < 1000 ? d : null; };
  const r = { casa: /draftea/i.test(T) ? "Draftea" : /caliente/i.test(T) ? "Caliente" : null, piernas: [] };
  // monto apostado
  let m = T.match(/(?:entrada|apuesta|monto|importe|stake|apostado|cantidad)\s*(?:total)?\s*:?\s*\$?\s*(\d{1,6}(?:[.,]\d{1,2})?)/i);
  r.monto = m ? num(m[1]) : null;
  // momio total
  m = T.match(/(?:momio|cuota|odds)\s*(?:total|combinad[ao])?\s*:?\s*([+-]\s?\d{3,5}|\d{1,3}[.,]\d{2})/i);
  r.momioTxt = m ? m[1].replace(/\s/g, "") : null; r.momio = aDec(r.momioTxt);
  // ganancia / pago potencial (puede venir antes o después del texto)
  m = T.match(/\$\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+(?:\.\d{2}))\s*(?:ganancia|pago|premio|cobro)/i) || T.match(/(?:ganancia|pago|premio|cobro|ganar[ií]as)\s*(?:potencial|posible|estimad[ao])?\s*:?\s*\$?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+(?:\.\d{2})?)/i);
  r.ganancia = m ? num(m[1]) : null;
  if (!r.momio && r.ganancia && r.monto) r.momio = r.ganancia / r.monto;            // si solo trae el pago total
  // selecciones: líneas que terminan con un momio americano
  const lin = T.split(/\n+/).map(x => x.trim()).filter(Boolean);
  const limpiaNombre = (s) => { const t = s.replace(/[^\p{L}\p{N} .&-]/gu, " ").replace(/\s+/g, " ").trim().split(" ");
    while (t.length > 1 && t[0].length <= 3 && !/^(fc|cf|ac|as|rb|sv|cd|ca|1\.)$/i.test(t[0])) t.shift(); return t.join(" ").replace(/\.\.\.$/, "").trim(); };
  lin.forEach((l, i) => {
    const k = l.match(/^(.*?[\p{L}].*?)\s+([+-]\d{3,4})\s*$/u);
    if (!k || /momio|cuota|entrada|ganancia|balance/i.test(l)) return;
    let sel = k[1].replace(/\b(gana(dor)?|resultado|final|1x2|pa|90)\b/gi, " ").replace(/[()'’]/g, " ").replace(/\s+/g, " ").trim();
    sel = limpiaNombre(sel).replace(/\s*\.{2,}$/, "");
    const equipos = [];
    for (let j = i + 1; j < lin.length && equipos.length < 2; j++) {
      if (/[+-]\d{3,4}\s*$/.test(lin[j]) || /^\W*-?\d+h|^\W*o\s*-?0h/i.test(lin[j])) break;
      const n = limpiaNombre(lin[j]); if (n.length >= 3 && /\p{L}{3}/u.test(n)) equipos.push(n);
    }
    r.piernas.push({ seleccion: sel, momioTxt: k[2], momio: aDec(k[2]), partido: equipos.length === 2 ? `${equipos[0]} vs ${equipos[1]}` : equipos[0] || "" });
  });
  r.parlay = r.piernas.length >= 2 || /parlay|combinada|m[uú]ltiple/i.test(T);
  // ¿el boleto ya terminó? (Draftea/Caliente marcan ganada, perdida, cancelada…)
  r.resultado = /\b(perdid[ao]s?|perdiste|no\s+gan[oó])\b/i.test(T) ? "pierde"
    : /\b(ganad[ao]s?|ganador|ganaste|pagad[ao]|cobrad[ao]|premiad[ao])\b/i.test(T) ? "gana"
    : /\b(anulad[ao]|cancelad[ao]|reembolsad[ao]|void)\b/i.test(T) ? "nula" : null;
  return r;
}
// ===== Boletos de Draftea ("MI ENTRADA"): el encabezado Entrada / Momio / pago se lee aparte (más nítido)
// y las selecciones salen de los bloques que empiezan con "Final" / "En vivo" / la hora.
function draftCabeza(txt) {
  const t = String(txt || "").replace(/\n+/g, " ");
  const i = t.search(/entrada/i), z = i >= 0 ? t.slice(i) : t;
  const mo = z.match(/([+-])\s?(\d{1,2}[,.]\d{3}|\d{3,5})(?![\d.,])/);
  if (!mo || mo.index > 90) return {};            // el momio total va junto a "Entrada"; si está lejos no es el encabezado
  const antes = z.slice(0, mo.index), despues = z.slice(mo.index + mo[0].length);
  const n = s => Number(String(s).replace(/,(?=\d{3}\b)/g, "").replace(",", "."));
  const m1 = [...antes.matchAll(/[$#S]?\s?(\d{1,6}(?:[.,]\d{1,2})?)(?![\d])/g)].pop(), m2 = despues.match(/[$#S]?\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d{1,7}(?:\.\d{2})?)/);
  return { momioTxt: mo[1] + mo[2].replace(/[,.]/g, ""), monto: m1 ? n(m1[1]) : null, pago: m2 ? n(m2[1]) : null };
}
function draftPiernas(txt) {
  const lin = String(txt || "").split(/\n+/).map(x => x.trim()).filter(Boolean), pier = [];
  const inicio = l => /^(final|en\s*vivo|pendiente|\d{1,2}:\d{2}|\d+h\s*:?\s*\d+m)\b/i.test(l);
  let i = 0;
  while (i < lin.length) {
    if (!inicio(lin[i])) { i++; continue; }
    const bloque = [lin[i]]; i++;
    while (i < lin.length && !inicio(lin[i]) && !/^creado/i.test(lin[i])) bloque.push(lin[i++]);
    const t = bloque.join("\n"), cab = bloque[0].match(/\b([A-Z]{2,4})\s*\(\d+\)\s*vs\s*\(\d+\)\s*([A-Z]{2,4})\b/);
    if (/goles\s*totales|totales|puntos|carreras/i.test(t) || (cab && !/gana\b/i.test(t))) {
      const ln = t.match(/(?:^|\s)(\d?\d[.,]5)(?!\d)|(?:^|\s)\D?4?(\d)(5)(?=\s|$)/m);
      let linea = null;
      if (ln && ln[1]) { linea = ln[1].replace(",", "."); if (linea.length === 4 && Number(linea) > 9) linea = linea.slice(1); }
      else if (ln) linea = ln[2] + ".5";
      const bajo = /↓|menos|under/i.test(t), que = /puntos/i.test(t) ? "puntos" : /carreras/i.test(t) ? "carreras" : "goles";
      pier.push({ seleccion: linea ? `${bajo ? "Menos" : "Más"} de ${linea} ${que}` : `${bajo ? "Menos" : "Más"} ${que}`, partido: cab ? `${cab[1]} vs ${cab[2]}` : "" });
    } else {
      const g = t.match(/gana\b[^\n]*?(?:9[0o]['’°!]?|pa\W*\d?\W*)*\s*([\p{L}][\p{L} .'-]{2,}?)\s*(?:\.{2,}|…)?\s*[+-]\d/iu);
      const eq = bloque.slice(1).map(x => x.replace(/^[^\p{L}]*(?:\p{L}{1,2}\W+)?/u, "").replace(/\s+\d+\s*\|?\s*$/, "").replace(/\s+[O0]\s*$/, "").trim())
        .filter(x => /^\p{Lu}[\p{L}.' -]{2,}$/u.test(x) && !/^gana\b/i.test(x));
      let sel = g ? g[1].replace(/\b(pa|gana)\b/gi, "").replace(/\s+/g, " ").trim() : "";
      const completo = eq.find(e => sel && e.toLowerCase().startsWith(sel.toLowerCase().slice(0, 6)));
      if (completo) sel = completo;
      pier.push({ seleccion: sel ? `${sel} gana` : "Ganador", partido: eq.length >= 2 ? `${eq[0]} vs ${eq[1]}` : "" });
    }
  }
  return pier;
}
async function prepCabeza(file) {         // solo la parte de arriba del boleto, en blanco y negro bien marcado
  const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(file); });
  const W = 1200, esc = W / img.width, H = Math.round(Math.min(img.height * esc, W * .42));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0, W, img.height * esc);
  const d = g.getImageData(0, 0, W, H), px = d.data; let suma = 0;
  for (let i = 0; i < px.length; i += 4) suma += px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11;
  const oscuro = suma / (px.length / 4) < 128; let mn = 255, mx = 0; const gr = new Float32Array(px.length / 4);
  for (let i = 0, k = 0; i < px.length; i += 4, k++) { let v = px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11; if (oscuro) v = 255 - v; gr[k] = v; mn = Math.min(mn, v); mx = Math.max(mx, v); }
  for (let i = 0, k = 0; i < px.length; i += 4, k++) { const v = (gr[k] - mn) * 255 / Math.max(1, mx - mn) > 170 ? 255 : 0; px[i] = px[i + 1] = px[i + 2] = v; }
  g.putImageData(d, 0, 0); return c;
}
$("f-foto").addEventListener("change", async () => {
  const file = $("f-foto").files[0]; if (!file) return;
  const tx = $("f-ocr-txt");
  try {
    tx.textContent = "⏳ Cargando el lector (solo la primera vez tarda)…";
    if (!tesseract) { await cargarScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"); tesseract = window.Tesseract; }
    tx.textContent = "🔎 Leyendo tu boleto…";
    const imagen = await capPreparar(file).catch(() => file);
    const { data } = await tesseract.recognize(imagen, "spa+eng", { logger: m => { if (m.status === "recognizing text") tx.textContent = `🔎 Leyendo… ${Math.round(m.progress * 100)}%`; } });
    const b = boletoLeer(data.text || "");
    if (/mi\s*entrada|draftea|entrada\s+mo/i.test(data.text || "")) {          // 🟣 formato Draftea
      tx.textContent = "🔎 Leyendo el encabezado del boleto…";
      let cab = {}, t2 = "";
      try { t2 = (await tesseract.recognize(await prepCabeza(file), "spa+eng")).data.text || ""; cab = draftCabeza(t2); } catch (e) {}
      if (!cab.momioTxt) cab = draftCabeza(data.text);
      const aD = m => { const n = Number(m); return n > 0 ? 1 + n / 100 : 1 + 100 / -n; };
      if (cab.monto) b.monto = cab.monto;
      if (cab.momioTxt) { b.momioTxt = cab.momioTxt; b.momio = aD(cab.momioTxt); }
      if (cab.pago) b.ganancia = cab.pago;
      if (!b.momio && b.ganancia && b.monto) { b.momio = b.ganancia / b.monto; b.momioTxt = aAmericano(b.momio); }
      const pier = draftPiernas(data.text);
      if (pier.length) { b.piernas = pier; b.parlay = pier.length >= 2; }
      b.casa = "Draftea";
      const todo = data.text + "\n" + t2;
      if (/[gs]anador|ganaste/i.test(todo)) b.resultado = "gana"; else if (/perdedor|perdid[ao]|perdiste/i.test(todo)) b.resultado = "pierde";
    }
    // si la selección salió cortada ("Bayer Leverkus..."), usa el nombre completo del partido
    b.piernas.forEach(q => { const eq = (q.partido || "").split(" vs ").find(e => capNorm(e).startsWith(capNorm(q.seleccion)) && q.seleccion.length >= 4); if (eq) q.seleccion = eq; });
    const momioTxt = b.momioTxt || (b.momio ? aAmericano(b.momio) : b.piernas.length === 1 ? b.piernas[0].momioTxt : null);
    if (b.parlay && b.piernas.length >= 2) {
      if (vista === "bot") irA("normal");                                   // los parlays van a apuestas normales
      $("f-sel").value = `Parlay de ${b.piernas.length}: ${b.piernas.map(q => q.seleccion).join(" + ")}`.slice(0, 120);
      let pt = ""; for (const q of b.piernas) { const n = (pt ? pt + " · " : "") + (q.partido || q.seleccion); if (n.length > 116) { pt += " …"; break; } pt = n; }
      $("f-partido").value = pt;
    } else if (b.piernas.length === 1) {
      $("f-sel").value = b.piernas[0].seleccion.slice(0, 60); if (b.piernas[0].partido) $("f-partido").value = b.piernas[0].partido.slice(0, 80);
    }
    if (momioTxt) $("f-cuota").value = momioTxt;
    if (b.monto) $("f-monto").value = b.monto;
    if (b.casa) $("f-casa").value = b.casa;
    if (b.resultado) ponerEstado(b.resultado);
    vistaPrevia();
    const leido = [b.piernas.length && (b.parlay ? `parlay de ${b.piernas.length}` : "selección"), momioTxt && "momio", b.monto && "monto", b.casa && "casa"].filter(Boolean);
    if (!leido.length) { tx.textContent = "😕 No pude leer bien el boleto. Llénalo a mano o prueba con una captura más clara."; }
    else {
      const cuadra = b.ganancia && b.monto && b.momio ? Math.abs(b.monto * b.momio - b.ganancia) < Math.max(0.6, b.ganancia * 0.02) : null;
      let h = `✅ Leí: ${leido.join(", ")}. Revisa antes de guardar.`;
      if (b.resultado) h += `<br><b>${b.resultado === "gana" ? "🏆 El boleto dice que ya la ganaste" : b.resultado === "pierde" ? "❌ El boleto dice que ya la perdiste" : "➖ El boleto dice que se anuló"}</b>: la guardo ya calificada (cámbialo arriba si no es así).`;
      if (b.parlay && b.piernas.length) h += `<div class="bol-lista">${b.piernas.map(q => `<div><span>${admEsc(q.seleccion)}<small>${admEsc(q.partido || "")}</small></span><b class="num">${q.momio ? aAmericano(q.momio) : admEsc(q.momioTxt)}</b></div>`).join("")}</div>`;
      if (b.monto || b.ganancia) h += `<div class="bol-res">${b.monto ? `Apuesta <b>$${b.monto.toFixed(2)}</b>` : ""}${momioTxt ? ` · momio <b>${admEsc(momioTxt)}</b>` : ""}${b.ganancia ? ` · paga <b>$${b.ganancia.toFixed(2)}</b>` : ""}${cuadra === true ? " ✓" : cuadra === false ? " ⚠️ no cuadra, revisa" : ""}</div>`;
      if (b.parlay) { const prod = b.piernas.reduce((x, q) => x * (q.momio || 1), 1); if (b.momio && prod > 1 && Math.abs(prod - b.momio) / b.momio > 0.05) h += `<small class="hint" style="display:block;margin:0">Se ven ${b.piernas.length} selecciones; si tu parlay tiene más (o un "boost"), se guarda con el momio total del boleto.</small>`; }
      tx.innerHTML = h;
    }
  } catch (e) { tx.textContent = "No se pudo leer la foto. Llénalo a mano."; }
  $("f-foto").value = "";
});

$("login").addEventListener("submit", async e => {
  e.preventDefault();
  $("l-btn").disabled = true; estado("Entrando…");
  try {
    const result = await webRequest("login", { usuario: $("l-user").value.trim(), pass: $("l-pass").value });
    if (!result.token) throw new Error("El servidor no inició la sesión.");
    $("l-pass").value = "";
    if (guardarSesion(result.token)) location.reload();
    else await cargar();
  } catch (error) { estado(error.message || "No se pudo iniciar sesión."); }
  $("l-btn").disabled = false;
});

vista = location.hash.slice(1) || "inicio";
try { aplicarDiseno(); } catch (e) {}
// ---------------------------------------------------------------- 📝 Opiniones
const opEsc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const OP_TIPO = { idea: "💡 Idea", error: "🐞 Falla", opinion: "💬 Opinión" };
const OP_EST = { nueva: "🆕 Nueva", vista: "👀 Vista", en_proceso: "🔧 En proceso", hecha: "✅ Hecha", no: "🚫 No se hará" };
let opTipo = "idea", opEstrellas = 0, opFiltro = "todas", opDatos = null;
(function initOpiniones() {
  const sel = $("op-seccion");
  Object.entries(SECCIONES).forEach(([k, [i, n]]) => { if (k !== "opiniones") sel.insertAdjacentHTML("beforeend", `<option value="${k}">${i} ${n}</option>`); });
  sel.insertAdjacentHTML("beforeend", `<option value="telegram">🤖 El bot de Telegram</option><option value="general">🌐 En general</option>`);
  document.querySelectorAll(".op-tipo button").forEach(b => b.onclick = () => {
    opTipo = b.dataset.t; document.querySelectorAll(".op-tipo button").forEach(x => x.setAttribute("aria-selected", x === b));
    $("op-estrellas").hidden = opTipo !== "opinion";
    $("op-texto").placeholder = { idea: "Ej.: que el bot me avise cuando empiece el partido donde aposté…",
      error: "Ej.: en Historial no me sale el escudo del Toluca (qué hiciste y qué pasó)…", opinion: "¿Qué te gusta y qué no? ¿Qué cambiarías?" }[opTipo];
  });
  document.querySelectorAll("#op-estrellas button").forEach(b => b.onclick = () => {
    opEstrellas = Number(b.dataset.e); document.querySelectorAll("#op-estrellas button").forEach(x => x.classList.toggle("on", Number(x.dataset.e) <= opEstrellas));
  });
  document.querySelectorAll("#op-filtro button").forEach(b => b.onclick = () => {
    opFiltro = b.dataset.f; document.querySelectorAll("#op-filtro button").forEach(x => x.setAttribute("aria-pressed", x === b)); pintarOpiniones();
  });
  $("op-form").onsubmit = async (e) => {
    e.preventDefault();
    const texto = $("op-texto").value.trim();
    if (texto.length < 3) { $("op-msg").textContent = "Escribe tu comentario."; return; }
    const btn = e.target.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      await api("opinar", { tipo: opTipo, texto, seccion: $("op-seccion").value, estrellas: opTipo === "opinion" && opEstrellas ? opEstrellas : null });
      $("op-texto").value = ""; opEstrellas = 0; document.querySelectorAll("#op-estrellas button").forEach(x => x.classList.remove("on"));
      $("op-msg").textContent = "🙌 ¡Gracias! Ya le llegó al creador. Te avisamos por Telegram cuando la revise.";
      cargarOpiniones();
    } catch (err) { $("op-msg").textContent = err.message; }
    btn.disabled = false;
  };
  $("op-lista").onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const id = Number(b.closest(".op-item").dataset.id);
    try {
      if (b.dataset.voto) await api("opinion_votar", { id });
      else if (b.dataset.est) await api("opinion_estado", { id, estado: b.dataset.est });
      else if (b.dataset.resp) {
        const t = b.closest(".op-item").querySelector("textarea").value.trim(); if (!t) return;
        await api("opinion_estado", { id, respuesta: t });
      } else return;
      cargarOpiniones();
    } catch (err) { alert(err.message); }
  };
})();
async function cargarOpiniones() {
  try { opDatos = await api("opiniones"); pintarOpiniones(); }
  catch (e) { $("op-lista").innerHTML = `<p class="hint">${opEsc(e.message)}</p>`; }
}
function pintarOpiniones() {
  if (!opDatos) return;
  const r = opDatos.resumen || {};
  $("op-resumen").textContent = [r.promedio ? `⭐ ${r.promedio} de 5 (${r.calificaciones} calificaciones)` : "", r.hechas ? `✅ ${r.hechas} ideas ya hechas` : "",
    opDatos.dueno && r.nuevas ? `🆕 ${r.nuevas} sin revisar` : ""].filter(Boolean).join(" · ");
  let l = opDatos.lista || [];
  if (opFiltro === "mias") l = l.filter(o => o.mia);
  if (opFiltro === "abiertas") l = l.filter(o => !["hecha", "no"].includes(o.estado));
  if (opFiltro === "hechas") l = l.filter(o => o.estado === "hecha");
  if (!l.length) { $("op-lista").innerHTML = `<p class="hint">Todavía no hay nada aquí. ¡Sé el primero!</p>`; return; }
  const fecha = (d) => new Date(d).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
  $("op-lista").innerHTML = l.map(o => `<div class="op-item${o.mia ? " mia" : ""}" data-id="${o.id}">
    <div class="op-cab"><b style="color:var(--fg)">${OP_TIPO[o.tipo]}</b><span class="op-est ${o.estado}">${OP_EST[o.estado]}</span>
      <span>${o.mia ? "Tú" : opEsc(o.nombre)} · ${fecha(o.creado)}</span>${o.seccion && SECCIONES[o.seccion] ? `<span>${SECCIONES[o.seccion].join(" ")}</span>` : ""}
      ${o.estrellas ? `<span style="color:#f2b632">${"★".repeat(o.estrellas)}</span>` : ""}</div>
    <div>${opEsc(o.texto)}</div>
    ${o.respuesta ? `<div class="op-resp"><b>Respuesta:</b> ${opEsc(o.respuesta)}</div>` : ""}
    <div class="op-acc">${o.mia ? (o.votos ? `<span class="hint" style="margin:0">👍 ${o.votos} quieren esto también</span>` : "")
      : `<button type="button" data-voto="1" aria-pressed="${o.vote}">👍 Yo también${o.votos ? ` · ${o.votos}` : ""}</button>`}</div>
    ${opDatos.dueno ? `<div class="op-acc">${Object.entries(OP_EST).filter(([k]) => k !== "nueva").map(([k, v]) => `<button type="button" data-est="${k}" aria-pressed="${o.estado === k}">${v}</button>`).join("")}</div>
      <div style="display:grid;grid-template-columns:1fr auto;gap:6px"><textarea rows="1" placeholder="Responderle…" style="font:inherit;padding:6px 10px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--fg)"></textarea><button type="button" data-resp="1">Enviar</button></div>` : ""}
  </div>`).join("");
}

// ---------------------------------------------------------------- ⚖️ Términos
const TERM_V = "2026-11-10";
let terminosOk = false;
async function revisarTerminos() {
  if (terminosOk) return;
  try { const r = await api("terminos"); if (r && r.v === TERM_V) { terminosOk = true; return; } } catch (e) { return; }
  $("terminos").hidden = false;
  $("tm-ok").onchange = () => { $("tm-aceptar").disabled = !$("tm-ok").checked; };
  await new Promise((ok) => {
    $("tm-aceptar").onclick = async () => {
      $("tm-aceptar").disabled = true;
      try { await api("aceptar_terminos", { v: TERM_V }); terminosOk = true; $("terminos").hidden = true; ok(); }
      catch (e) { $("tm-aceptar").disabled = false; alert(e.message); }
    };
  });
}

$("salto-sen").onclick = () => $("sen-sec").scrollIntoView({ behavior: "smooth" });
$("salto-mis").onclick = () => $("mis-apuestas").scrollIntoView({ behavior: "smooth" });

// ---------------------------------------------------------------- 🎟️ Registro con código (sin Telegram)
(function initRegistro() {
  const url = new URL(location.href);
  const code = url.searchParams.get("invita");
  if (code) {
    $("r-cod").value = code.toUpperCase().slice(0, 12);
    $("reg-det").open = true;
    url.searchParams.delete("invita");
    history.replaceState(null, "", url);
  }
  $("reg").addEventListener("submit", async e => {
    e.preventDefault();
    if (!$("r-ok").checked) { estado("Tienes que aceptar los términos."); return; }
    $("r-btn").disabled = true; estado("Creando tu cuenta…");
    try {
      const result = await webRequest("registro", { datos: {
        codigo: $("r-cod").value.trim(), nombre: $("r-nom").value.trim(),
        usuario: ($("nx-reg-email").disabled ? $("r-user") : $("nx-reg-email")).value.trim(), pass: $("r-pass").value, v: TERM_V,
      } });
      $("r-pass").value = "";
      if (result.aviso) {
        estado(result.aviso);
        return;
      }
      if (!result.token) throw new Error("El servidor no inició la sesión.");
      terminosOk = true;
      if (guardarSesion(result.token)) location.reload();
      else await cargar();
    } catch (error) { estado(error.message || "No se pudo crear la cuenta."); }
    finally { $("r-btn").disabled = false; }
  });
})();

// ---------------------------------------------------------------- 👤 Quién soy (dueño / solo página) y uso
let yo = null;
async function revisarYo() {
  if (yo) return;
  try { yo = await api("yo"); } catch (e) { return; }
  pushRefrescar(); bjContar(); bjDesdeUrl();
  if (yo.momio && yo.momio !== MOMIO) cambiarMomio(yo.momio, false);
  if (vista === "inicio") preguntaMomio();
  if (yo.dueno) { window.__dueno = true; $("menu-admin").hidden = false; }
  else { window.__dueno = false; $("menu-admin").hidden = true; }
}
const usoVisto = new Set();
function registrarUso(v) {
  if (usoVisto.has(v) || !token) return;
  usoVisto.add(v);
  api("uso", { seccion: v }).catch(() => {});
}

// ---------------------------------------------------------------- 🔔 Mis avisos
const AV_LIGAS = [["ligamx", "⚽ Liga MX"], ["europa", "⚽ Europa"], ["champions", "🏆 Champions / Europa League"], ["nfl", "🏈 NFL"], ["nba", "🏀 NBA"], ["mlb", "⚾ MLB"]];
// tipo, ícono, nombre, explicación, si viene prendido en celular / Telegram, y si Telegram es fijo (lleva botones para confirmar)
const AV_TIPOS = [
  ["senales", "🎯", "Señales nuevas", "Cuando el bot encuentra partidos que convienen (con tus ligas y tu % mínimo).", true, true],
  ["resultados", "🏁", "Resultado de tus apuestas", "Cuando termina un partido que apostaste. Por Telegram siempre te llega para confirmarlo.", true, true, true],
  ["movimientos", "⚡", "Movimientos fuertes de Pinnacle", "Cuando el dinero de los profesionales mueve mucho una línea.", false, true],
  ["comunidad", "💬", "Publicaciones", "Cuando alguien publica en la comunidad, comparte lo que está apostando o sube un ticket a su perfil.", true, true],
  ["historias", "📸", "Historias", "Cuando alguien sube una historia de 24 horas. Al tocarla se abre directo.", true, false],
  ["retos", "⚔️", "Retos", "Cuando alguien te reta. Por Telegram siempre te llega con los botones.", true, true, true],
  ["melate", "🎱", "Salió el Melate", "Melate, Revancha, Revanchita y Retro: los números y cómo le fue a cada teoría.", true, false],
  ["progol", "⚽", "Resultados de quinielas", "Progol, Media Semana y Protouch: cuántos atinó el favorito y cuánto habría pagado cada boleto.", true, false],
  ["quiniela", "🎟️", "Quiniela nueva", "Cuando sale la quiniela de la semana con sus probabilidades.", false, false],
  ["resumen", "🗓️", "Tu resumen", "A la hora y los días que elijas abajo.", true, false],
];
const AV_INC = [["banca", "Mi banca del bot y lo que tengo en juego"], ["dia", "Cómo me fue hoy (o ayer, si es en la mañana)"], ["semana", "Mis últimos 7 días y el mes"],
  ["senales", "Cuántos partidos tienen señal hoy"], ["sorteos", "Quinielas abiertas y cuándo empiezan"]];
const AV_DIAS = ["D", "L", "M", "M", "J", "V", "S"];
let avDatos = {}, avSel = {};
const avQuiere = (k, canal) => {
  const n = (avDatos.notif || {})[k], t = AV_TIPOS.find(x => x[0] === k);
  if (n && typeof n[canal] === "boolean") return n[canal];
  if (k === "movimientos" && canal === "tg") return avDatos.movimientos !== false;
  return canal === "cel" ? t[4] : t[5];
};
(function initAvisos() {
  const h = (n) => `${n % 12 || 12}:00 ${n < 12 ? "a.m." : "p.m."}`;
  ["av-de", "av-a", "av-res-hora"].forEach((id, k) => { for (let i = 0; i < 24; i++) $(id).insertAdjacentHTML("beforeend", `<option value="${i}">${h(i)}</option>`); $(id).value = [23, 7, 21][k]; });
  $("av-prob").oninput = () => { const v = Number($("av-prob").value); $("av-prob-txt").textContent = v ? `${v}% o más` : "Todas"; };
  $("av-res-on").onchange = () => { $("av-res-cfg").hidden = !$("av-res-on").checked; };
  $("av-guardar").onclick = async () => {
    $("av-guardar").disabled = true;
    try { await guardarAvisos(); $("av-msg").textContent = "✅ Listo. Desde ahora te aviso así."; }
    catch (e) { $("av-msg").textContent = e.message; }
    $("av-guardar").disabled = false;
  };
  $("av-cel-activar").onclick = activarPush;
  $("av-cel-quitar").onclick = quitarPush;
  $("av-cel-probar").onclick = async () => {
    $("av-cel-probar").disabled = true;
    try { const r = await api("push_prueba", {}); $("av-cel-otros").textContent = r.enviados ? "📨 Enviada. Debe llegarte en unos segundos." : "No se pudo enviar. Desactiva y vuelve a activar."; }
    catch (e) { $("av-cel-otros").textContent = e.message; }
    $("av-cel-probar").disabled = false;
  };
  $("av-res-probar").onclick = async () => {
    $("av-res-probar").disabled = true;
    try { await guardarAvisos(); const r = await api("push_prueba", { tipo: "resumen" });
      $("av-msg").textContent = r.enviados || r.porTg ? "📨 Te mandé tu resumen" + (r.enviados ? " al celular" : "") + (r.porTg ? (r.enviados ? " y" : "") + " por Telegram" : "") + "." : "Activa las notificaciones en este celular (arriba) o prende ✈️ en Tu resumen para recibirlo."; }
    catch (e) { $("av-msg").textContent = e.message; }
    $("av-res-probar").disabled = false;
  };
})();
async function guardarAvisos() {
  const ligas = [...document.querySelectorAll("#av-ligas button[aria-pressed=true]")].map(b => b.dataset.l);
  const notif = {};
  AV_TIPOS.forEach(([k]) => { notif[k] = { cel: !!avSel[k + ":cel"], tg: !!avSel[k + ":tg"] }; });
  const incluir = {}; AV_INC.forEach(([k]) => { incluir[k] = $("av-inc-" + k).checked; });
  const avisos = { ligas, prob_min: Number($("av-prob").value) / 100,
    silencio: $("av-sil").checked ? { de: Number($("av-de").value), a: Number($("av-a").value) } : null,
    movimientos: !!avSel["movimientos:tg"], notif,
    resumen: { activo: $("av-res-on").checked, hora: Number($("av-res-hora").value),
      dias: [...document.querySelectorAll("#av-res-dias button[aria-pressed=true]")].map(b => Number(b.dataset.d)), incluir } };
  await api("avisos_set", { avisos });
  avDatos = { ...avDatos, ...avisos };
}
async function cargarAvisos() {
  try { avDatos = (await api("avisos_get")) || {}; } catch (e) { avDatos = {}; }
  const soloWeb = !!(yo && yo.solo_web);
  if (soloWeb) $("av-nota").textContent = "Toca 📱 para recibirlo como notificación del celular. Tu cuenta es solo de página, así que ✈️ Telegram no aplica (si lo quieres, pide acceso al bot).";
  // tipos
  const cont = $("av-tipos"); cont.innerHTML = ""; avSel = {};
  AV_TIPOS.forEach(([k, ic, nom, desc, , , tgFijo]) => {
    const f = el("div", "av-tipo"), tx = el("div");
    tx.append(el("b", "", nom), el("small", "", desc));
    f.append(el("span", "ic", ic), tx);
    ["cel", "tg"].forEach(canal => {
      const bt = el("button", "", canal === "cel" ? "📱" : "✈️"); bt.type = "button";
      let v = avQuiere(k, canal);
      if (canal === "tg" && (soloWeb || tgFijo)) { bt.disabled = true; v = !soloWeb && !!tgFijo; }
      avSel[k + ":" + canal] = v;
      bt.setAttribute("aria-pressed", String(v));
      bt.setAttribute("aria-label", `${nom}: ${canal === "cel" ? "notificación del celular" : "Telegram"}`);
      bt.title = canal === "cel" ? "Notificación del celular" : tgFijo ? "Por Telegram siempre llega (trae botones)" : "Telegram";
      bt.onclick = () => { avSel[k + ":" + canal] = !avSel[k + ":" + canal]; bt.setAttribute("aria-pressed", String(avSel[k + ":" + canal])); };
      f.append(bt);
    });
    cont.append(f);
  });
  // resumen
  const rs = avDatos.resumen || {};
  $("av-res-on").checked = !!rs.activo; $("av-res-cfg").hidden = !rs.activo;
  $("av-res-hora").value = rs.hora ?? 21;
  const dd = $("av-res-dias"); dd.innerHTML = "";
  [1, 2, 3, 4, 5, 6, 0].forEach(i => {
    const b = el("button", "", AV_DIAS[i]); b.type = "button"; b.dataset.d = i;
    b.setAttribute("aria-label", ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][i]);
    b.setAttribute("aria-pressed", String((rs.dias || []).includes(i)));
    b.onclick = () => b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
    dd.append(b);
  });
  const inc = $("av-res-inc"); inc.innerHTML = "";
  AV_INC.forEach(([k, t]) => {
    const l = el("label"), c = el("input"); c.type = "checkbox"; c.id = "av-inc-" + k; c.checked = !(rs.incluir && rs.incluir[k] === false);
    l.append(c, t); inc.append(l);
  });
  // ligas, %, silencio
  const bar = $("av-ligas"); bar.innerHTML = "";
  AV_LIGAS.forEach(([k, t]) => {
    const b = el("button", "", t); b.type = "button"; b.dataset.l = k;
    b.setAttribute("aria-pressed", !!(avDatos.ligas || []).includes(k));
    b.onclick = () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true");
    bar.append(b);
  });
  $("av-prob").value = Math.round((avDatos.prob_min || 0) * 100); $("av-prob").oninput();
  $("av-sil").checked = !!avDatos.silencio;
  if (avDatos.silencio) { $("av-de").value = avDatos.silencio.de; $("av-a").value = avDatos.silencio.a; }
  pushPintar();
}

// ---- 🔔 bandeja de avisos (la campanita de arriba)
const BJ_DIA = (iso) => {
  const f = new Date(iso), hoy = new Date(), ayer = new Date(Date.now() - 864e5);
  const k = (d) => d.toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" });
  return k(f) === k(hoy) ? "HOY" : k(f) === k(ayer) ? "AYER" : f.toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", weekday: "long", day: "numeric", month: "short" }).toUpperCase();
};
const bjHora = (iso) => new Date(iso).toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City", hour: "numeric", minute: "2-digit" });
const bjTarjeta = (d) => { try { return "/api/tarjeta?d=" + btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); } catch (e) { return null; } };
let bjNumero = 0, bjRevision = 0;
const bjHistorica = () => document.documentElement.dataset.consultaV1 === "1";
function bjContador(n) {
  const c = $("campana-n"), b = $("campana");
  const antes = bjNumero;
  bjNumero = n;
  c.hidden = !n; c.textContent = n > 99 ? "99+" : String(n || "");
  b.setAttribute("aria-label", n ? `Avisos: ${n} sin leer` : "Avisos");
  if (n > antes) { b.classList.remove("hay"); void b.offsetWidth; b.classList.add("hay"); }
}
async function bjContar() {
  if (!token) return;
  const sesion = sesionGeneracion, revision = bjRevision;
  try {
    const d = await api("bandeja_n");
    if (sesion === sesionGeneracion && revision === bjRevision) bjContador(d.n);
  } catch (e) {}
}
function bjEstado(mensaje = "") {
  const estado = $("bj-estado");
  estado.textContent = mensaje;
  estado.hidden = !mensaje;
}
async function bjAbrir() {
  $("bandeja").hidden = false; $("bj-cerrar").focus();
  $("bj-leer").hidden = true;
  bjEstado();
  const L = $("bj-lista"); L.innerHTML = '<p class="bj-vacio">Cargando…</p>';
  try { await bjCargar(); }
  catch (e) { L.textContent = ""; bjEstado(e.message || "No se pudieron cargar tus avisos."); }
}
async function bjCargar() {
  const sesion = sesionGeneracion, revision = ++bjRevision;
  const d = await api("bandeja");
  if (sesion !== sesionGeneracion || revision !== bjRevision || $("bandeja").hidden) return;
  bjContador(d.no_leidas);
  const permisos = d.permisos || [];
  const puedeMarcar = !bjHistorica() || permisos.includes("bandeja_leer");
  const boton = $("bj-leer");
  boton.hidden = bjHistorica() && !permisos.includes("bandeja_leer_todo");
  boton.disabled = !d.no_leidas && !d.lista.some(aviso => !aviso.leido);
  bjDatos = { d, puedeMarcar };
  bjPintar();
}
// Filtros de la bandeja: agrupan por tipo de aviso en el navegador; no borran ni ocultan nada del historial.
const BJ_GRUPOS = { comunidad: ["comunidad", "historias", "retos", "quiniela"], bitacora: ["resultados", "senales", "movimientos", "resumen"], sorteos: ["melate", "progol"] };
const bjGrupo = tipo => Object.keys(BJ_GRUPOS).find(g => BJ_GRUPOS[g].includes(tipo)) || "sistema";
let bjDatos = null, bjFiltro = "todos";
function bjPintarFiltros() {
  const caja = $("bj-filtros"), lista = bjDatos?.d.lista || [];
  const n = { todos: lista.length, nuevos: lista.filter(a => !a.leido).length };
  lista.forEach(a => { const g = bjGrupo(a.tipo); n[g] = (n[g] || 0) + 1; });
  caja.hidden = lista.length < 2;
  caja.querySelectorAll("[data-f]").forEach(b => {
    const f = b.dataset.f;
    b.hidden = f !== "todos" && f !== "nuevos" && !n[f];
    b.setAttribute("aria-pressed", String(bjFiltro === f));
    b.querySelector("span").textContent = n[f] ? String(n[f]) : "";
    b.onclick = () => { bjFiltro = f; bjPintar(); };
  });
}
function bjPintar() {
  if (!bjDatos) return;
  const { d, puedeMarcar } = bjDatos;
  bjPintarFiltros();
  const L = $("bj-lista");
  L.innerHTML = "";
  if (!d.lista.length) { L.append(el("p", "bj-vacio", "Aquí se guardan tus avisos: señales, resultados, Melate, Progol, comunidad y tu resumen. Elige cuáles quieres en ⚙️.")); return; }
  const lista = d.lista.filter(a => bjFiltro === "todos" || (bjFiltro === "nuevos" ? !a.leido : bjGrupo(a.tipo) === bjFiltro));
  if (!lista.length) { L.append(el("p", "bj-vacio", bjFiltro === "nuevos" ? "Estás al día: no tienes avisos sin leer." : "No hay avisos de este tipo.")); return; }
  let dia = "";
  lista.forEach(a => {
    const dd = BJ_DIA(a.creado);
    if (dd !== dia) { dia = dd; L.append(el("div", "bj-dia", dd)); }
    const it = el("button", "bj-item" + (a.leido ? "" : " nuevo")); it.type = "button"; it.dataset.grupo = bjGrupo(a.tipo);
    const ic = el("img", "ic"); ic.src = `/iconos/${a.tipo}.png`; ic.alt = ""; ic.onerror = () => { ic.src = "/iconos/app.png"; };
    const tx = el("div"); tx.append(el("b", "", a.titulo));
    if (a.cuerpo) tx.append(el("p", "", a.cuerpo));
    tx.append(el("small", "", bjHora(a.creado)));
    if (!a.leido) tx.prepend(el("span", "sr-only", "Sin leer. "));
    it.append(ic, tx);
    if (a.img) { const u = bjTarjeta(a.img); if (u) { const im = el("img", "tj"); im.loading = "lazy"; im.alt = ""; im.src = u; it.append(im); } }
    it.onclick = () => {
      if (!a.leido && puedeMarcar) api("bandeja_leer", { id: a.id }).then(bjContar).catch(() => {});
      bjCerrar();
      if (perfil?.social && a.social_tipo === "solicitud") { void social.requests(); return; }
      if (/[?&](historia|ml)=/.test(a.url || "")) { bjDesdeUrl(a.url); return; }
      const h = String(a.url || "").split("#")[1];
      if (h) irA(h);
    };
    L.append(it);
  });
}
function bjCerrar() { $("bandeja").hidden = true; $("campana").focus(); }
$("campana").onclick = bjAbrir;
$("bj-cerrar").onclick = bjCerrar;
$("bandeja").addEventListener("click", (e) => { if (e.target.id === "bandeja") bjCerrar(); });
$("bandeja").addEventListener("keydown", (e) => { if (e.key === "Escape") bjCerrar(); });
$("bj-ajustes").onclick = () => { bjCerrar(); irA("avisos"); };
$("bj-leer").onclick = async () => {
  const boton = $("bj-leer"), sesion = sesionGeneracion;
  boton.disabled = true;
  bjEstado();
  try {
    await api(bjHistorica() ? "bandeja_leer_todo" : "bandeja_leer", {});
    if (sesion !== sesionGeneracion) return;
    if ($("bandeja").hidden) await bjContar();
    else {
      await bjCargar();
      bjEstado("Avisos marcados como leídos.");
    }
  } catch (e) {
    if (sesion !== sesionGeneracion) return;
    boton.disabled = false;
    bjEstado(e.message || "No se pudo actualizar la bandeja.");
  }
};
document.addEventListener("visibilitychange", () => { if (!document.hidden) bjContar(); });
setInterval(() => { if (!document.hidden) bjContar(); }, 120000);
// abrir desde una notificación: ?aviso=ID#seccion → se marca leído y se va a esa sección (?historia=ID abre esa historia)
function bjDesdeUrl(u) {
  try {
    const url = new URL(u || location.href, location.origin), id = url.searchParams.get("aviso"), hz = url.searchParams.get("historia");
    if (url.origin !== location.origin) return;
    const push = url.searchParams.get("push");
    if (push && token) {
      if (!u) { url.searchParams.delete("push"); history.replaceState(null,"",url.pathname+url.search+url.hash); }
      void pushCenter.openTarget(push);
      return;
    }
    if (id && token) api("bandeja_leer", { id: bjHistorica() ? id : Number(id) }).then(bjContar).catch(() => {});
    if (hz) { hzPendiente = Number(hz); hzRefrescar(true); }
    const mt = url.searchParams.get("ml");
    if (mt) { mlTab = mt; document.querySelectorAll("#ml-tabs [data-ml]").forEach(x => x.setAttribute("aria-selected", String(x.dataset.ml === mt))); if (!$("v-melate").hidden && mlD) mlPintar(); }
    if ((url.searchParams.has("aviso") || hz || mt) && !u) { url.searchParams.delete("aviso"); url.searchParams.delete("historia"); url.searchParams.delete("ml"); history.replaceState(null, "", url.pathname + url.search + url.hash); }
    if (u && url.hash) irA(url.hash.slice(1));
  } catch (e) {}
}
if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.tipo === "aviso") bjContar();
  if (d.tipo === "suscripcion" && token && listo) pushCenter.subscriptionChanged();
  if (d.tipo === "ir") bjDesdeUrl(d.u);
});

// ---- 📱 notificaciones del celular (Web Push)
const pushSoportado = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
function u8(b64) { const p = "=".repeat((4 - b64.length % 4) % 4), s = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, c => c.charCodeAt(0)); }
function nombreCel() {
  const ua = navigator.userAgent;
  const m = ua.match(/Android [\d.]+; ([^;)]+)/);
  return (m ? m[1].replace(/ Build.*/, "") : /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Computadora" : "Celular").slice(0, 40);
}
async function pushSub() {
  if (!pushSoportado()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}
async function pushPintar() {
  const est = $("av-cel-estado"), act = $("av-cel-activar"), pr = $("av-cel-probar"), qu = $("av-cel-quitar");
  pr.hidden = qu.hidden = true; act.hidden = false; act.disabled = false;
  if (!pushSoportado()) {
    est.textContent = esIOS && !instalada()
      ? "En iPhone primero agrega la Bitácora a tu pantalla de inicio (Compartir > Agregar a inicio), ábrela desde ahí y vuelve aquí. Necesitas iOS 16.4 o más nuevo."
      : "Este navegador no permite notificaciones. Usa Chrome en Android, o en iPhone agrégala a tu pantalla de inicio.";
    act.hidden = true; return;
  }
  if (Notification.permission === "denied") {
    est.textContent = "Bloqueaste las notificaciones para esta página. Para activarlas: en Chrome toca el candado o ⋮ > Configuración del sitio > Notificaciones > Permitir, y vuelve a entrar.";
    act.hidden = true; return;
  }
  const sub = await pushSub().catch(() => null);
  if (sub && Notification.permission === "granted") {
    est.textContent = "✅ Activadas en este celular. Elige abajo qué te llega aquí (📱).";
    act.hidden = true; pr.hidden = qu.hidden = false;
  } else {
    est.textContent = "Recibe avisos como cualquier app, aunque la Bitácora esté cerrada." + (esIOS ? " (iPhone: solo desde la app agregada a tu pantalla de inicio.)" : "");
  }
  try {
    const mis = await api("push_mis");
    const otros = mis.filter(m => !sub || m.endpoint !== sub.endpoint);
    $("av-cel-otros").textContent = otros.length ? `También activadas en: ${otros.map(m => m.nombre || "otro celular").join(", ")}.` : "";
  } catch (e) {}
}
async function activarPush() {
  const act = $("av-cel-activar"); act.disabled = true;
  try {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { await pushPintar(); $("av-cel-estado").textContent = "No diste permiso. Si cambias de opinión, toca Activar otra vez."; return; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) { const { llave } = await api("push_llave"); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(llave) }); }
    await api("push_alta", { sub: sub.toJSON(), nombre: nombreCel() });
    await pushPintar();
    try { await api("push_prueba", {}); } catch (e) {}
  } catch (e) { $("av-cel-estado").textContent = "No se pudo activar: " + (e.message || e); }
  act.disabled = false;
}
async function quitarPush() {
  try {
    const sub = await pushSub();
    if (sub) { await api("push_baja", { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  } catch (e) {}
  pushPintar();
}
// al entrar, si este celular ya tenía notificaciones, se vuelve a ligar a la cuenta (por si cambió de usuario o el navegador la renovó)
async function pushRefrescar() {
  try {
    if (!pushSoportado() || Notification.permission !== "granted") return;
    const sub = await pushSub();
    if (sub) await api("push_alta", { sub: sub.toJSON(), nombre: nombreCel() });
  } catch (e) {}
}

// ---------------------------------------------------------------- 🛠️ Administrador
const admEsc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function haceCuanto(iso) {
  if (!iso) return "nunca";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`;
}
async function cargarAdmin() {
  let d; try { d = await api("admin_panel"); } catch (e) { $("adm-kpis").innerHTML = `<p class="hint">${admEsc(e.message)}</p>`; return; }
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  const activosHoy = (d.uso_dias.find(x => x.dia === hoy) || {}).usuarios || 0;
  const cred = d.estado.creditos, esc = d.estado.escaneo;
  $("adm-kpis").innerHTML = [
    [d.usuarios.filter(u => u.activo).length, "usuarios activos"], [activosHoy, "entraron hoy"],
    [d.apuestas_hoy, "apuestas (24 h)"], [d.opiniones_nuevas, "opiniones sin revisar"],
    [cred ? cred.valor.restantes : "—", `créditos de momios${cred ? " · " + haceCuanto(cred.actualizado) : ""}`],
    [esc ? esc.valor.senales : "—", `señales del último escaneo${esc ? " · " + haceCuanto(esc.actualizado) : ""}`],
  ].map(([n, t]) => `<div><b class="num">${admEsc(n)}</b><small>${t}</small></div>`).join("");
  $("admin-punto").hidden = !(d.solicitudes.length || d.opiniones_nuevas);
  $("adm-sol").innerHTML = d.solicitudes.length ? d.solicitudes.map(x => `<div class="adm-fila"><div>ID <span class="num">${admEsc(x.chat_id)}</span><small>${haceCuanto(x.fecha)} · el número te llegó por Telegram</small></div><button type="button" class="primary" data-acepta="${admEsc(x.chat_id)}">Aceptar</button></div>`).join("")
    : `<p class="hint" style="margin:0">No hay solicitudes pendientes.</p>`;
  const base = location.origin + "/?invita=";
  $("adm-inv").innerHTML = d.invitaciones.map(i => {
    const vivo = Date.parse(i.expira) > Date.now() && i.usos < i.usos_max;
    return `<div class="adm-fila"><div><b class="num" style="letter-spacing:.12em">${admEsc(i.codigo)}</b> · ${i.usos}/${i.usos_max} usados${i.nota ? " · " + admEsc(i.nota) : ""}
      <small>${vivo ? "vence " + new Date(i.expira).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "cerrada"}</small></div>
      <div style="display:flex;gap:4px">${vivo ? `<button type="button" data-compartir="${admEsc(i.codigo)}">Compartir</button><button type="button" data-cerrar="${admEsc(i.codigo)}">✕</button>` : ""}</div></div>`;
  }).join("");
  const maxU = Math.max(1, ...d.uso_dias.map(x => x.usuarios));
  $("adm-uso-dias").innerHTML = d.uso_dias.length ? d.uso_dias.map(x => `<div style="height:${Math.max(4, x.usuarios / maxU * 100)}%" title="${x.dia}: ${x.usuarios} usuarios, ${x.vistas} vistas"><span>${x.usuarios}</span></div>`).join("")
    : `<p class="hint" style="margin:0">Todavía no hay datos: se empiezan a contar desde hoy.</p>`;
  const maxS = Math.max(1, ...d.uso_secciones.map(x => x.vistas));
  $("adm-uso-sec").innerHTML = d.uso_secciones.slice(0, 12).map(x => `<div class="adm-sec"><span>${(SECCIONES[x.seccion] || ["", x.seccion]).join(" ")}</span><i style="width:${x.vistas / maxS * 100}%"></i><span class="num">${x.vistas} · ${x.usuarios}👤</span></div>`).join("");
  $("adm-us").innerHTML = d.usuarios.map(u => `<div class="adm-fila" style="${u.activo ? "" : "opacity:.5"}"><div><b>${admEsc(u.nombre || "—")}</b> ${u.solo_web ? "🌐" : "✈️"}
      <small>${u.solo_web ? "solo página" : "Telegram"}${u.web ? "" : " · sin cuenta web"} · entró ${haceCuanto(u.ultima_vez)} · ${u.apuestas_7d} apuestas esta semana · ${u.terminos ? "✅ términos" : "⚠️ sin aceptar términos"}</small></div>
      ${yo && String(u.chat_id) !== "" ? `<button type="button" data-us="${admEsc(u.chat_id)}" data-activo="${u.activo ? 0 : 1}">${u.activo ? "Quitar" : "Reactivar"}</button>` : ""}</div>`).join("");
}
(function initAdmin() {
  $("adm-invitar").onclick = async () => {
    try { await api("admin_invitar", { usos: Number($("adm-usos").value), dias: Number($("adm-dias").value), nota: $("adm-nota").value.trim() }); $("adm-nota").value = ""; cargarAdmin(); }
    catch (e) { alert(e.message); }
  };
  $("v-admin").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    try {
      if (b.dataset.compartir) {
        const url = location.origin + "/?invita=" + b.dataset.compartir;
        const txt = `Te invito a la Bitácora de Apuestas 🎯\nEntra aquí y crea tu cuenta: ${url}\nCódigo: ${b.dataset.compartir}`;
        if (navigator.share) await navigator.share({ text: txt }).catch(() => {});
        else { await navigator.clipboard.writeText(txt); b.textContent = "¡Copiado!"; }
        return;
      }
      if (b.dataset.cerrar) { await api("admin_invitacion_cerrar", { codigo: b.dataset.cerrar }); }
      else if (b.dataset.acepta) { const nombre = prompt("¿Cómo se llama?", "Amigo"); if (nombre === null) return; await api("admin_aceptar", { chat_id: b.dataset.acepta, nombre }); }
      else if (b.dataset.us) {
        if (b.dataset.activo === "0" && !confirm("¿Quitarle el acceso? Ya no podrá entrar ni recibirá avisos.")) return;
        await api("admin_usuario", { chat_id: b.dataset.us, activo: b.dataset.activo === "1" });
      } else return;
      cargarAdmin();
    } catch (err) { alert(err.message); }
  });
})();

// ---------------------------------------------------------------- 🧭 Tour de bienvenida
const TOUR = [
  { c: "Bienvenida", t: "👋 ¡Bienvenido a la Bitácora!", d: "Te voy a enseñar TODA la app, sección por sección (unos 3 minutos). Usa “Siguiente” y “Atrás”; puedes salir cuando quieras y repetir el tour desde el menú > Tour de la app." },
  { c: "Bienvenida", t: "🎯 ¿Para qué sirve?", d: "El bot compara los momios de Caliente y Draftea contra Pinnacle (la casa más exacta) y te avisa cuando te pagan DE MÁS. No adivina quién gana: te dice cuándo el precio está barato. Aquí llevas tus cuentas, sigues partidos y juegas con amigos." },
  { c: "Lo básico", v: "inicio", sel: "#inicio", t: "🏠 Inicio", d: "Consulta partidos, noticias, historias y actividad de tu comunidad. Cada tarjeta tiene un enlace para abrir su sección." },
  { c: "Lo básico", v: "inicio", sel: "#ini-editar", t: "✏️ Editar inicio", d: "Acomoda las tarjetas con las flechas ▲▼ y oculta las que no uses con el ojo. Se guarda en tu cuenta." },
  { c: "Lo básico", sel: "#abrir-menu", t: "☰ El menú", d: "Aquí están todas las secciones, por grupos. También se abre deslizando desde la orilla izquierda. Abajo del menú está la Ayuda: este tour, la guía en PDF y los términos." },
  { c: "Lo básico", sel: "#refrescar", t: "↻ Actualizar", d: "Trae lo más nuevo (señales, marcadores, apuestas). La app también se actualiza sola en varias secciones." },
  { c: "Tus apuestas", v: "bot", sel: "#v-bot .hero", t: "🤖 Banca del bot", d: "La banca que usas SOLO para las señales del bot: cuánto llevas, la ganancia real, el récord, el ROI y lo que tienes en juego. Con “Retirar” y “Depositar” registras cuando sacas o metes dinero." },
  { c: "Tus apuestas", v: "bot", sel: ".salto-bar", t: "⤵️ Atajos", d: "Te llevan directo a las señales o a tus apuestas, sin tener que bajar." },
  { c: "Tus apuestas", v: "bot", sel: "#sen-sec", t: "🎯 Señales del bot", d: "Cada señal dice el partido, la selección, la probabilidad estimada (%), el MOMIO MÍNIMO y cuánto apostar. ⭐ = la más probable de ese mercado. Regla de oro: apuesta solo si tu casa paga igual o más que el mínimo." },
  { c: "Tus apuestas", v: "bot", sel: "#sen-filtro", t: "🔎 Filtros", d: "Filtra por Hoy, Mañana, futbol, NFL, NBA, MLB o solo la más probable. Se muestran 3 partidos; “Ver todas” abre el resto." },
  { c: "Tus apuestas", v: "bot", sel: "#ir-conviene", t: "✅ Antes de apostar", d: "Este botón te lleva a ¿Conviene?, donde escribes lo que te ofrece Caliente o Draftea y te digo si está barata, justa o cara." },
  { c: "Tus apuestas", v: "bot", sel: "#suerte-sec", t: "📏 ¿Vas bien o es suerte?", d: "El CLV compara tu momio contra el cierre de Pinnacle: si es positivo, le ganas al mercado aunque pierdas apuestas sueltas. La gráfica muestra lo real contra lo esperado; dentro de la franja = suerte normal." },
  { c: "Tus apuestas", v: "bot", sel: "#mis-apuestas", t: "📋 Registrar una apuesta", d: "Toca “Lo aposté” en una señal y se llena solo: escribe el momio que te dieron y guarda. También puedes llenarlo con 📷 la foto del boleto." },
  { c: "Tus apuestas", v: "bot", sel: "#pend", t: "⏳ Pendientes", d: "Tus apuestas en juego. Cuando termina el partido el bot te pregunta por Telegram si ganó, o lo marcas aquí con Ganó / Perdió / Nula." },
  { c: "Tus apuestas", v: "conviene", sel: "#ck-form", t: "🔍 El checador", d: "Escribe lo que ves en el casino, por ejemplo “Ravens -250” o “más 2.5 1.90”, elige la casa y toca Checar: BARATA (métele), JUSTA (mejor no) o CARA (no la metas), con el momio mínimo que necesitas." },
  { c: "Tus apuestas", v: "conviene", sel: "#cv-senales", t: "👥 Capturar y votar", d: "En cada señal escribe lo que paga Caliente y Draftea: al instante sale si conviene y tus amigos lo ven. Vota “La apuesto / Paso”. Si encuentras valor, a tus amigos les llega aviso." },
  { c: "Tus apuestas", v: "normal", sel: "#v-normal .hero", t: "🎲 Apuestas normales", d: "Tus parlays y corazonadas, APARTE de la banca del bot. Aquí ves cuánto ganas o pierdes por tu cuenta, tu saldo en la casa y un límite semanal opcional." },
  { c: "Tus apuestas", v: "resultados", sel: "#v-resultados", t: "📜 Historial", d: "Todas tus apuestas cerradas con estadísticas por liga y por casa. Descarga tu Excel o arma la tarjeta de tu semana para compartir." },
  { c: "Partidos", v: "hoy", sel: "#v-hoy", t: "📺 Hoy", d: "Marcadores de ayer, hoy y mañana de tus ligas, en vivo. Toca un partido para ver su ficha: goles, tarjetas, estadísticas y alineaciones. “Mis apuestas” resalta donde apostaste." },
  { c: "Partidos", v: "tablas", sel: "#v-tablas", t: "📊 Tablas", d: "Posiciones de Liga MX, Europa, Champions, NFL, NBA y MLB con goleadores y asistencias. Toca un equipo para ver su página." },
  { c: "Partidos", v: "guru", sel: "#v-guru", t: "🔮 Gurú", d: "Pronósticos con modelos matemáticos (Dixon-Coles, xG y Elo) comparados contra Pinnacle, con el marcador de quién acierta más en los últimos 200 partidos. Úsalo como segunda opinión." },
  { c: "Partidos", v: "lineas", sel: "#v-lineas", t: "📈 Movimiento de líneas", d: "Cómo cambió la probabilidad de Pinnacle entre escaneos. Si sube mucho, el dinero de los profesionales le está entrando." },
  { c: "Con amigos", v: "comunidad", sel: "#v-comunidad", t: "💬 Comunidad", d: "Publica texto, la foto de tu apuesta o un link. Reacciona a lo de tus amigos. Las publicaciones se borran solas después del tiempo que elijas." },
  { c: "Con amigos", v: "quiniela", sel: "#v-quiniela", t: "🏆 Quiniela", d: "Pronostica local, empate o visita sin dinero. 1 punto por acierto y tabla entre amigos." },
  { c: "Con amigos", v: "retos", sel: "#v-retos", t: "⚔️ Retos 1 vs 1", d: "Reta a un amigo a un partido (con castigo opcional). Le llega por Telegram para aceptar y al final el bot les dice quién ganó." },
  { c: "Para practicar", v: "practica", sel: "#pr-modo", t: "🎮 Práctica y Torneo", d: "Apuestas de mentira con los momios del bot. En “Torneo semanal” todos empiezan el lunes con $1,000 y gana quien acabe el domingo con más: hay premios para la mascota." },
  { c: "Tú", v: "diseno", sel: "#v-diseno", t: "🎨 Mi diseño", d: "Elige si ves los momios en americano (+150) o decimal (2.50), los colores, el fondo (¡hasta un estadio real!), la letra y qué secciones salen en tu menú." },
  { c: "Tú", v: "equipo", sel: "#eq-form", t: "⭐ Mi equipo", d: "Busca tu equipo favorito: la app toma sus colores, tu mascota usa su playera y el bot te avisa antes de cada partido suyo." },
  { c: "Tú", v: "avisos", sel: "#v-avisos", t: "🔔 Mis avisos", d: "La campanita 🔔 de arriba guarda todos tus avisos. Aquí activas las notificaciones en tu celular y elige qué te llega y por dónde (celular o Telegram): señales, resultados, Melate, Progol, comunidad… También tu resumen a la hora que quieras." },
  { c: "Tú", v: "opiniones", sel: "#op-form", t: "📝 Opiniones", d: "¿Algo falla o tienes una idea? Mándala aquí. Ves las de todos, puedes apoyarlas con 👍 y te avisamos cuando se revisen o se hagan." },
  { c: "Final", v: "inicio", t: "🤖 No olvides Telegram", d: "El bot te manda las señales a las 7:00 y 18:00. Ahí también puedes escribir “Ravens -250?” para checar un momio, “señales” para verlas otra vez o “guía” para recibir el manual." },
  { c: "Final", v: "inicio", t: "🙌 ¡Listo!", d: "Recuerda: apuesta solo cuando te paguen igual o más que el mínimo, montos chicos y nunca para recuperar. Esto es una herramienta, no dinero seguro. ¡Suerte!" },
];
let tourPaso = 0, tourLuz = null, tourBur = null;
function tourColocar(desplazar) {
  if (!tourBur) return;
  const p = TOUR[tourPaso], H = innerHeight, bh = tourBur.offsetHeight, m = 10;
  const tgt = p.sel && document.querySelector(p.sel);
  if (!tgt || tgt.offsetParent === null) {
    Object.assign(tourLuz.style, { top: H / 2 + "px", left: "50%", width: "0px", height: "0px" });
    tourBur.style.top = Math.max(m, Math.round((H - bh) / 2)) + "px";
    return;
  }
  const fijo = getComputedStyle(tgt).position === "fixed" || !!tgt.closest("header, .topbar, [class*=barra-sup]");
  let r = tgt.getBoundingClientRect();
  // Cuánto alto puede tener la luz para que quepa la burbuja abajo
  const maxH = Math.max(56, H - bh - 96);
  const hh = Math.min(r.height, maxH);
  if (desplazar && !fijo) {
    const y0 = Math.max(70, Math.round((H - bh - hh - 30) / 2));
    window.scrollTo({ top: Math.max(0, scrollY + r.top - y0), left: 0, behavior: "instant" });
    r = tgt.getBoundingClientRect();
  }
  const pad = 6, top = r.top - pad, alto = hh + pad * 2;
  Object.assign(tourLuz.style, { top: top + "px", left: Math.max(4, r.left - pad) + "px", width: Math.min(innerWidth - 8, r.width + pad * 2) + "px", height: alto + "px" });
  let y;
  if (top + alto + 12 + bh <= H - m) y = top + alto + 12;          // abajo
  else if (top - 12 - bh >= m) y = top - 12 - bh;                   // arriba
  else y = H - bh - m;                                              // pegada abajo, siempre visible
  tourBur.style.top = Math.max(m, Math.round(y)) + "px";
}
function tourMostrar() {
  const p = TOUR[tourPaso];
  if (p.v && vista !== p.v) irA(p.v);
  tourBur.querySelector("b").textContent = p.t; tourBur.querySelector("p").textContent = p.d;
  tourBur.querySelector(".tb-pie span").textContent = `${tourPaso + 1} de ${TOUR.length}`;
  tourBur.querySelector(".tb-cap small").textContent = p.c ? p.c.toUpperCase() : "";
  tourBur.querySelector(".tb-barra i").style.width = ((tourPaso + 1) / TOUR.length * 100) + "%";
  tourBur.querySelector("[data-atras]").style.visibility = tourPaso ? "visible" : "hidden";
  tourBur.querySelector("[data-sig]").textContent = tourPaso === TOUR.length - 1 ? "¡Va!" : "Siguiente →";
  const paso = tourPaso;
  setTimeout(() => { if (paso === tourPaso) tourColocar(true); }, p.v ? 450 : 60);
  // por si la sección termina de cargar después y cambia de tamaño
  setTimeout(() => { if (paso === tourPaso) tourColocar(false); }, 1300);
}
let tourRaf = 0;
function tourSeguir() { if (!tourBur || tourRaf) return; tourRaf = requestAnimationFrame(() => { tourRaf = 0; tourColocar(false); }); }
addEventListener("scroll", tourSeguir, { passive: true });
addEventListener("resize", tourSeguir);
function tourFin(ok) {
  tourLuz && tourLuz.remove(); tourBur && tourBur.remove(); tourLuz = tourBur = null;
  try { localStorage.setItem("tour-visto", "1"); } catch (e) {}
  irA("inicio"); ok && ok();
}
function iniciarTour() {
  return new Promise((ok) => {
    cerrarMenu && cerrarMenu();
    tourPaso = 0;
    tourLuz = el("div", "tour-luz"); tourBur = el("div", "tour-burbuja");
    tourBur.setAttribute("role", "dialog"); tourBur.setAttribute("aria-live", "polite");
    tourBur.innerHTML = `<div class="tb-cap"><small></small><button type="button" data-saltar aria-label="Salir del tour">✕</button></div><div class="tb-barra"><i></i></div><b></b><p style="margin:0"></p>
      <div class="tb-pie"><button type="button" data-atras>← Atrás</button><span></span><button type="button" class="primary" data-sig>Siguiente →</button></div>`;
    document.body.append(tourLuz, tourBur);
    tourBur.querySelector("[data-saltar]").onclick = () => tourFin(ok);
    tourBur.querySelector("[data-sig]").onclick = () => { if (++tourPaso >= TOUR.length) tourFin(ok); else tourMostrar(); };
    tourBur.querySelector("[data-atras]").onclick = () => { if (tourPaso > 0) { tourPaso--; tourMostrar(); } };
    tourMostrar();
  });
}
function tourSiNuevo() {
  let visto = false; try { visto = localStorage.getItem("tour-visto") === "1"; } catch (e) {}
  return visto ? Promise.resolve() : iniciarTour();
}
$("ver-tour").onclick = (e) => { e.preventDefault(); cerrarMenu(); setTimeout(iniciarTour, 350); };

// ---------------------------------------------------------------- 🔢 Formato de momio
document.addEventListener("click", (e) => { const b = e.target.closest("[data-momio]"); if (b) { cambiarMomio(b.dataset.momio); const q = b.closest(".momio-pregunta"); if (q) q.remove(); } });
document.querySelectorAll("[data-momio]").forEach(b => b.setAttribute("aria-pressed", b.dataset.momio === MOMIO));
function preguntaMomio() {
  if (!yo || yo.momio || $("momio-pregunta")) return;
  const q = el("div", "momio-pregunta"); q.id = "momio-pregunta";
  q.innerHTML = `<b>🔢 ¿Cómo prefieres ver los momios?</b><span class="hint" style="margin:0">Lo puedes cambiar cuando quieras en Mi diseño.</span>
    <div><button type="button" data-momio="americano">Americano<small>+150 · -200</small></button><button type="button" data-momio="decimal">Decimal<small>2.50 · 1.50</small></button></div>`;
  $("inicio").before(q);
}

// ---------------------------------------------------------------- 🏆 Torneo semanal
document.querySelectorAll("#pr-modo button").forEach(b => b.onclick = () => {
  prModo = b.dataset.m; document.querySelectorAll("#pr-modo button").forEach(x => x.setAttribute("aria-selected", x === b));
  boleto.clear(); pintarBoleto && pintarBoleto(); cargarPractica();
});
async function cargarTorneo() {
  try {
    const [t, pr] = await Promise.all([api("torneo"), practica ? Promise.resolve(practica) : api("practica")]);
    torneoDatos = t; practica = pr; pintarTorneo(); pintarPractica();
  } catch (e) { $("tor-panel").hidden = false; $("tor-panel").innerHTML = `<p class="empty">${admEsc(e.message || "No se pudo cargar el torneo.")}</p>`; }
}
function pintarTorneo() {
  const t = torneoDatos, panel = $("tor-panel");
  const ms = Date.parse(t.termina) - Date.now(), d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5);
  const yo = (t.tabla || []).findIndex(x => x.yo);
  let html = `<div class="tor-reloj"><div><b>⏳ Cierra el domingo a medianoche</b><small>Faltan ${d ? d + " d " : ""}${h} h · solo cuentan partidos que se juegan esta semana · mínimo 3 jugadas para entrar al podio</small></div>
    <div style="text-align:right"><b class="num">${yo >= 0 ? (yo + 1) + "°" : "—"}</b><small>tu lugar</small></div></div>`;
  html += `<div class="tor-tabla"><b style="padding:2px 4px 6px">📊 Tabla en vivo</b>`;
  if (!(t.tabla || []).length) html += `<p class="hint" style="margin:4px">Nadie ha jugado esta semana. ¡Sé el primero!</p>`;
  (t.tabla || []).forEach((x, i) => {
    const neto = x.banca - 1000;
    html += `<div class="tor-fila${x.yo ? " yo" : ""}"><span class="pos">${["🥇", "🥈", "🥉"][i] || i + 1}</span>
      <span>${admEsc(x.nombre)}<small> · ${x.n} jugadas${x.en_juego ? " · $" + Math.round(x.en_juego) + " en juego" : ""}${x.n < 3 ? " · le faltan " + (3 - x.n) : ""}</small></span>
      <span class="num ${neto > 0 ? "pos" : neto < 0 ? "neg" : ""}">${neto > 0 ? "+" : ""}${fmt0(neto)}</span><b class="num">${fmt0(x.banca)}</b></div>`;
  });
  html += `</div>`;
  const ant = t.anterior || [];
  if (ant.length) {
    const p = [ant[1], ant[0], ant[2]];
    html += `<div class="tor-tabla"><b style="padding:2px 4px 8px">🏆 Podio de la semana pasada</b><div class="tor-podio">${p.map((x, i) => x ? `<div class="${i === 1 ? "p1" : ""}"><b>${["🥈", "🥇", "🥉"][i]}</b>${admEsc(x.nombre)}<span class="num">${fmt0(x.banca)}</span></div>` : "<span></span>").join("")}</div></div>`;
  }
  html += `<p class="hint" style="margin:0">El campeón gana la insignia 🏆.${t.campeonatos ? ` Llevas ${t.campeonatos} campeonato(s).` : ""}</p>`;
  panel.innerHTML = html;
}

// ---------------------------------------------------------------- 📸 Leer momios de una captura de la casa (Caliente / Draftea)
// ===== LECTOR DE CAPTURAS (inicio) — se copia tal cual a index.html
const CAP_SKIP = new Set(["empate", "x", "1", "2", "draw", "pa", "partidos", "cambiar", "futbol", "fútbol", "money", "line", "goles", "populares", "todos", "balance", "acceder", "registrarse", "boleto", "roulette", "descargar", "futuras", "live"]);
const capNorm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
function capLev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// Lo que pudo leer el OCR en un botón de momio → posibles valores decimales
function capCandidatos(raw) {
  let t = String(raw || "").replace(/[#*]/g, "+").replace(/[—–]/g, "-").replace(/[,'’]/g, "").replace(/\s/g, "");
  t = t.replace(/^\(|\)$/g, "");
  const am = (n) => (n > 0 ? 1 + n / 100 : 1 + 100 / -n);
  let m;
  if ((m = t.match(/^([+-])(\d{3,5})$/))) { const n = Number(m[2]) * (m[1] === "-" ? -1 : 1); return Math.abs(n) >= 100 ? [am(n)] : []; }
  if ((m = t.match(/^4(\d{3})$/))) return [am(Number(m[1])), am(-Number(m[1]))].concat(Number(t) <= 5000 ? [am(Number(t))] : []);   // el "+" se lee como "4"
  if ((m = t.match(/^(\d{3,4})$/))) { const n = Number(m[1]); return n >= 100 ? [am(n), am(-n)] : []; }
  if ((m = t.match(/^(\d{1,2})[.,](\d{2})$/))) { const d = Number(m[1] + "." + m[2]); return d > 1 && d < 60 ? [d] : []; }
  return [];
}
// words: [{text, conf, x0, y0, x1, y1}] → filas con momios y el texto de alrededor
function capFilas(words) {
  const odds = [], txt = [];
  words.forEach((w) => {
    const c = capCandidatos(w.text);
    const h = w.y1 - w.y0, cy = (w.y0 + w.y1) / 2, cx = (w.x0 + w.x1) / 2;
    if (c.length && /\d/.test(w.text)) odds.push({ ...w, c, cy, cx, h });
    else if (/[a-záéíóúñü]{2,}/i.test(w.text) && (w.conf ?? 90) >= 35) txt.push({ ...w, cy, cx, h });
  });
  if (!odds.length) return [];
  const hs = odds.map((o) => o.h).sort((a, b) => a - b), tol = Math.max(8, hs[Math.floor(hs.length / 2)] * 0.9);
  odds.sort((a, b) => a.cy - b.cy);
  const filas = [];
  odds.forEach((o) => { const f = filas.find((r) => Math.abs(r.cy - o.cy) <= tol); if (f) { f.items.push(o); f.cy = (f.cy + o.cy) / 2; } else filas.push({ cy: o.cy, items: [o] }); });
  const buenas = filas.filter((f) => f.items.length >= 2 && f.items.length <= 3);
  // columnas (izquierda / centro / derecha) con todas las filas
  const xs = buenas.flatMap((f) => f.items.map((i) => i.cx)).sort((a, b) => a - b);
  const cols = [];
  xs.forEach((x) => { const c = cols.find((k) => Math.abs(k.x - x) < tol * 4); if (c) { c.n++; c.x += (x - c.x) / c.n; } else cols.push({ x, n: 1 }); });
  cols.sort((a, b) => a.x - b.x);
  let prev = -Infinity;
  return buenas.map((f) => {
    const arriba = txt.filter((w) => w.cy > prev + tol && w.cy < f.cy + tol)
      .filter((w) => !CAP_SKIP.has(capNorm(w.text)))
      .sort((a, b) => (Math.abs(a.cy - b.cy) < tol ? a.cx - b.cx : a.cy - b.cy));
    prev = f.cy;
    const porCol = cols.map(() => null);
    f.items.forEach((i) => { let k = 0; cols.forEach((c, j) => { if (Math.abs(c.x - i.cx) < Math.abs(cols[k].x - i.cx)) k = j; }); porCol[k] = i; });
    return { palabras: arriba.map((w) => capNorm(w.text)).filter(Boolean), texto: arriba.map((w) => w.text).join(" "), momios: porCol, ncols: cols.length };
  });
}
// ¿Qué tan bien aparece un equipo en las palabras? (0 a 1) y en qué posición
function capEquipo(nombre, palabras) {
  const toks = capNorm(nombre).split(" ").filter((t) => t.length >= 3 && !["fc", "cf", "sv", "ac", "club", "the", "de", "tsg"].includes(t));
  if (!toks.length) return { s: 0, pos: 99 };
  let ok = 0, pos = 99;
  toks.forEach((t) => {
    const i = palabras.findIndex((p) => p === t || (p.length >= 4 && t.startsWith(p)) || (t.length >= 4 && p.startsWith(t)) || (t.length >= 5 && capLev(p, t) <= 1));
    if (i >= 0) { ok++; pos = Math.min(pos, i); }
  });
  return { s: ok / toks.length, pos };
}
// Elige la combinación de lecturas que da un margen de casa razonable (si no, marca "revisar")
function capResolver(cands) {
  let mejor = null;
  const rec = (i, sel) => {
    if (i === cands.length) {
      const vals = sel.filter((v) => v);
      if (vals.length < 2) return;
      const over = vals.reduce((s, d) => s + 1 / d, 0);
      const meta = cands.length === 3 && vals.length === 3 ? 1.07 : vals.length === 2 && cands.length === 2 ? 1.05 : null;
      const pen = meta ? Math.abs(over - meta) : 0;
      if (!mejor || pen < mejor.pen) mejor = { sel: [...sel], pen, over, completo: !!meta };
      return;
    }
    const cs = cands[i] && cands[i].length ? cands[i] : [null];
    cs.forEach((c) => { sel.push(c); rec(i + 1, sel); sel.pop(); });
  };
  rec(0, []);
  if (!mejor) return { vals: cands.map(() => null), revisar: true };
  const revisar = !mejor.completo || mejor.over < 1.0 || mejor.over > 1.2;
  return { vals: mejor.sel, revisar };
}
// filas + partidos del bot (conv.partidos) → propuestas para guardar
function capEmparejar(filas, partidos) {
  return filas.map((f) => {
    let best = null;
    (partidos || []).forEach((p) => {
      const h2h = (p.mercados && p.mercados.h2h) || [];
      const eq = h2h.filter((o) => o.seleccion !== "Empate");
      if (eq.length !== 2) return;
      const a = capEquipo(eq[0].seleccion, f.palabras), b = capEquipo(eq[1].seleccion, f.palabras);
      const s = a.s + b.s;
      if (a.s >= 0.5 && b.s >= 0.5 && (!best || s > best.s)) best = { s, p, eq, orden: a.pos <= b.pos ? [eq[0], eq[1]] : [eq[1], eq[0]] };
    });
    const cands = f.momios.map((m) => (m ? m.c : null));
    const r = capResolver(cands);
    if (!best) return { texto: f.texto, partido: null, lecturas: f.momios.map((m) => (m ? m.text : "")), vals: r.vals };
    const emp = (best.p.mercados.h2h || []).find((o) => o.seleccion === "Empate");
    let sels;
    if (f.momios.length === 3 && emp) sels = [best.orden[0], emp, best.orden[1]];
    else if (f.momios.length === 3) sels = [best.orden[0], null, best.orden[1]];
    else sels = [best.orden[0], best.orden[1]];
    return { texto: f.texto, partido: best.p, revisar: r.revisar,
      opciones: sels.map((o, i) => (o ? { ...o, cuota: r.vals[i], leido: f.momios[i] ? f.momios[i].text : "" } : null)).filter(Boolean) };
  });
}

function capVeredicto(o, d) {
  if (!(d > 1)) return ["", ""];
  const v = o.prob * d - 1;
  return d >= o.minima ? ["barata", `Barata +${(v * 100).toFixed(1)}%`] : v > -0.02 ? ["justa", "Justa"] : ["cara", `Cara ${(v * 100).toFixed(1)}%`];
}
function capLeerMomio(t) {
  t = String(t || "").trim().replace(",", ".");
  if (/^[+-]?\d{3,5}$/.test(t)) { const n = Number(t); if (Math.abs(n) < 100) return null; return n > 0 ? 1 + n / 100 : 1 + 100 / -n; }
  const d = Number(t); return d > 1 && d < 60 ? d : null;
}
async function capPreparar(file) {
  const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(file); });
  const esc = Math.min(2, 1600 / img.width), c = document.createElement("canvas");
  c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
  const g = c.getContext("2d"); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
  let suma = 0; for (let i = 0; i < px.length; i += 4) suma += px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11;
  const oscuro = suma / (px.length / 4) < 128;
  let mn = 255, mx = 0; const gris = new Uint8ClampedArray(px.length / 4);
  for (let i = 0, k = 0; i < px.length; i += 4, k++) { let v = px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11; if (oscuro) v = 255 - v; gris[k] = v; if (v < mn) mn = v; if (v > mx) mx = v; }
  const r = Math.max(1, mx - mn);
  for (let i = 0, k = 0; i < px.length; i += 4, k++) { const v = (gris[k] - mn) * 255 / r; px[i] = px[i + 1] = px[i + 2] = v; }
  g.putImageData(d, 0, 0);
  return c;
}
$("cap-foto").addEventListener("change", async () => {
  const file = $("cap-foto").files[0]; if (!file) return;
  const res = $("cap-res"); res.innerHTML = `<p class="hint">⏳ Cargando el lector (solo la primera vez tarda)…</p>`;
  try {
    if (!conv) conv = await api("conviene");
    if (!tesseract) { await cargarScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"); tesseract = window.Tesseract; }
    const canvas = await capPreparar(file);
    const { data } = await tesseract.recognize(canvas, "spa+eng", { logger: m => { if (m.status === "recognizing text") res.innerHTML = `<p class="hint">🔎 Leyendo la captura… ${Math.round(m.progress * 100)}%</p>`; } });
    const words = (data.words || []).map(w => ({ text: w.text, conf: w.confidence, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }));
    const casa = /draftea/i.test(data.text) ? "Draftea" : /caliente/i.test(data.text) ? "Caliente" : "";
    const props = capEmparejar(capFilas(words), conv.partidos || []);
    pintarCaptura(props, casa);
  } catch (e) { res.innerHTML = `<p class="empty">No pude leer la captura: ${admEsc(e.message || e)}</p>`; }
  $("cap-foto").value = "";
});
function pintarCaptura(props, casa) {
  const res = $("cap-res"), ok = props.filter(p => p.partido), no = props.filter(p => !p.partido);
  if (!props.length) { res.innerHTML = `<p class="empty">No encontré momios en la imagen. Usa una captura de la lista de partidos con los momios a la vista (1 X 2 / Money line).</p>`; return; }
  let h = `<div style="display:grid;gap:8px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>Encontré ${ok.length} partido(s) del bot</b>
    <select id="cap-casa"><option ${casa === "Caliente" ? "selected" : ""}>Caliente</option><option ${casa === "Draftea" ? "selected" : ""}>Draftea</option></select></div>
    <span class="hint" style="margin:0">Revisa que los momios coincidan con tu captura (la lectura puede fallar) y corrige si hace falta.</span>`;
  ok.forEach((p, i) => {
    h += `<div class="cap-fila${p.revisar ? " revisar" : ""}" data-i="${i}"><div class="cap-tit"><b>${DEP(p.partido.deporte)} ${admEsc(p.partido.partido)}</b>${p.revisar ? `<span class="cap-ver justa">⚠️ revisa</span>` : ""}</div>`;
    p.opciones.forEach((o, k) => {
      const [cls, txt] = capVeredicto(o, o.cuota);
      h += `<div class="cap-op" data-k="${k}"><span>${admEsc(o.seleccion)}<small class="hint" style="display:block;margin:0">${(o.prob * 100).toFixed(0)}% · mín ${aAmericano(o.minima)}</small></span>
        <input inputmode="text" value="${o.cuota ? aAmericano(o.cuota) : ""}" placeholder="momio" aria-label="Momio de ${admEsc(o.seleccion)}"><span class="cap-ver ${cls}">${txt}</span></div>`;
    });
    h += `</div>`;
  });
  if (no.length) h += `<details><summary class="hint">${no.length} fila(s) que no están en las señales del bot</summary><p class="hint">${no.map(n => admEsc(n.texto || "¿?")).join(" · ")}</p></details>`;
  if (ok.length) h += `<button type="button" class="primary" id="cap-guardar">Guardar ${ok.reduce((s, p) => s + p.opciones.length, 0)} momios en ¿Conviene?</button>`;
  h += `</div>`;
  res.innerHTML = h;
  res.querySelectorAll(".cap-op input").forEach(inp => inp.addEventListener("input", () => {
    const f = inp.closest(".cap-fila"), p = ok[f.dataset.i], o = p.opciones[inp.closest(".cap-op").dataset.k];
    o.cuota = capLeerMomio(inp.value);
    const [cls, txt] = capVeredicto(o, o.cuota), v = inp.nextElementSibling; v.className = "cap-ver " + cls; v.textContent = txt;
  }));
  if ($("cap-guardar")) $("cap-guardar").onclick = async () => {
    const b = $("cap-guardar"); b.disabled = true; let n = 0, err = 0;
    const casaSel = $("cap-casa").value;
    for (const p of ok) for (const o of p.opciones) {
      if (!(o.cuota > 1)) continue;
      try { await api("cotizar", { evento: p.partido.evento, mercado: "h2h", seleccion: o.seleccion, casa: casaSel, cuota: o.cuota }); n++; } catch (e) { err++; }
    }
    res.innerHTML = `<p class="hint">✅ Guardé ${n} momio(s) de ${casaSel}${err ? ` (${err} no se pudieron)` : ""}. Abajo ves si conviene cada uno.</p>`;
    cargarConviene();
  };
}

// ---------------------------------------------------------------- 🐾 Interacción con la mascota
const FRASES_PET = {
  feliz: ["¡Jeje, cosquillas!", "¿Jugamos penales? ⚽", "¡Otra vez!", "¡Eres el mejor!", "¿Hoy sí metemos la buena?", "¡Me gusta mi playera!", "¿Y si revisamos las señales?", "😎 Soy la mascota más rica", "¡Vamos {equipo}!"],
  hambre: ["Tengo hambre… 🌮", "¿Me compras unos tacos?", "Un snack y juego contigo"],
  huesos: ["🦴 No tengo fuerzas…", "Necesito comer, porfa", "Gana una apuesta y me alimentas"],
};
const VOZ_PET = { gato: [700, 1100], perro: [260, 180], lagarto: [180, 120], tigre: [140, 90], pinguino: [900, 1300], jirafa: [420, 520] };
let petCtx = null, petTimer = null, petClicks = 0, petClickT = null, petMimoT = null;
function petSonido(especie, tipo = "feliz") {
  try {
    petCtx = petCtx || new (window.AudioContext || window.webkitAudioContext)();
    const [f1, f2] = VOZ_PET[especie] || [400, 600], t = petCtx.currentTime, o = petCtx.createOscillator(), g = petCtx.createGain();
    o.type = especie === "tigre" || especie === "lagarto" ? "sawtooth" : "triangle";
    o.frequency.setValueAtTime(tipo === "triste" ? f2 : f1, t); o.frequency.exponentialRampToValueAtTime(tipo === "triste" ? f1 * .7 : f2, t + .18);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .28);
    o.connect(g); g.connect(petCtx.destination); o.start(); o.stop(t + .3);
  } catch (e) {}
}
function petParticulas(emojis, n, x, y) {
  const w = $("pet-wrap");
  for (let i = 0; i < n; i++) {
    const s = el("span", "p-part", emojis[i % emojis.length]);
    s.style.left = (x ?? 85) + (Math.random() - .5) * 40 + "px"; s.style.top = (y ?? 60) + "px";
    s.style.setProperty("--dx", (Math.random() - .5) * 90 + "px"); s.style.animationDelay = i * 70 + "ms";
    w.append(s); setTimeout(() => s.remove(), 1400 + i * 70);
  }
}
function petDecir(txt) {
  const b = $("burbuja"); b.hidden = false; b.textContent = txt;
  clearTimeout(petTimer); petTimer = setTimeout(() => { const m = mascota && estadoMascota(mascota); if (m === "feliz") b.hidden = true; else pintarMascota(); }, 2600);
}
function petAnim(cls) { const w = $("pet-wrap"); w.classList.remove("salta", "gira"); void w.offsetWidth; w.classList.add(cls); setTimeout(() => w.classList.remove(cls), 950); }
function petFrase(est) {
  const fav = perfil && perfil.equipo_fav, lista = FRASES_PET[est] || FRASES_PET.feliz;
  return azar(lista).replace("{equipo}", fav && fav.nombre ? fav.nombre.split(" ").slice(-1)[0] : "equipo");
}
(function initPet() {
  const w = $("pet-wrap");
  w.setAttribute("role", "button"); w.setAttribute("aria-label", "Toca a tu mascota"); w.tabIndex = 0;
  const especie = () => (mascota && mascota.mascota && mascota.mascota.especie) || "perro";
  const toque = (ev) => {
    if (!mascota) return;
    const est = estadoMascota(mascota), r = w.getBoundingClientRect();
    const x = ev && ev.clientX ? ev.clientX - r.left : 85, y = ev && ev.clientY ? ev.clientY - r.top : 60;
    petClicks++; clearTimeout(petClickT);
    petClickT = setTimeout(() => {
      const n = petClicks; petClicks = 0;
      if (est !== "feliz") { petAnim("salta"); petSonido(especie(), "triste"); petParticulas(est === "huesos" ? ["🦴", "💧"] : ["🍽️", "🌮"], 3, x, y); petDecir(petFrase(est)); return; }
      if (n >= 2) { petAnim("gira"); petSonido(especie()); petParticulas(["⭐", "✨", "⚽", "🎉"], 8, x, y); petDecir(azar(["¡Mira mi truco! 🤸", "¡Voltereta!", "¿Viste eso? 😎"])); if (navigator.vibrate) navigator.vibrate([15, 30, 15]); }
      else { petAnim("salta"); petSonido(especie()); petParticulas(["❤️", "💚", "✨"], 4, x, y); petDecir(petFrase(est)); if (navigator.vibrate) navigator.vibrate(10); }
    }, 260);
  };
  w.addEventListener("click", toque);
  w.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toque(); } });
  // mantener presionado = acariciar
  w.addEventListener("pointerdown", (ev) => {
    clearTimeout(petMimoT);
    petMimoT = setTimeout(() => {
      if (!mascota) return; petClicks = -99;                                  // que no cuente como toque
      w.classList.add("mimo"); petDecir(azar(["Mmm… 😌", "¡Qué rico!", "Ronroneo modo ON", "No pares 🥰"]));
      const iv = setInterval(() => petParticulas(["💕", "💗"], 1), 260);
      const fin = () => { clearInterval(iv); w.classList.remove("mimo"); petClicks = 0; w.removeEventListener("pointerup", fin); w.removeEventListener("pointerleave", fin); };
      w.addEventListener("pointerup", fin); w.addEventListener("pointerleave", fin);
      petSonido(especie());
    }, 550);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach(t => w.addEventListener(t, () => clearTimeout(petMimoT)));
  // voltea a ver tu dedo / el mouse
  $("corral").addEventListener("pointermove", (ev) => {
    const r = w.getBoundingClientRect(), dx = (ev.clientX - (r.left + r.width / 2)) / r.width;
    w.style.transform = `perspective(400px) rotateY(${Math.max(-18, Math.min(18, dx * 22))}deg)`;
  });
  $("corral").addEventListener("pointerleave", () => { w.style.transform = ""; });
  // destellos y pista
  const c = $("corral");
  for (let i = 0; i < 6; i++) { const b = el("i", "brillo"); b.style.left = 10 + Math.random() * 80 + "%"; b.style.top = 8 + Math.random() * 50 + "%"; b.style.animationDelay = i * .55 + "s"; c.append(b); }
  c.append(el("div", "pet-tip", "Tócala · doble toque = truco · mantén presionado = apapacho"));
  // de vez en cuando hace algo sola
  setInterval(() => {
    if (!mascota || vista !== "juegos" || document.hidden || Math.random() < .5) return;
    if (estadoMascota(mascota) === "feliz") { petAnim(Math.random() < .3 ? "gira" : "salta"); if (Math.random() < .4) petDecir(petFrase("feliz")); }
  }, 9000);
})();
// imagen de la mascota para los juegos (penales: es la portera)
function petImagen(estado = "feliz") {
  if (!mascota || !mascota.mascota) return null;
  const fav = perfil && perfil.equipo_fav, hex = c => /^#[0-9a-f]{6}$/i.test(c || "") ? c : null;
  const c1 = (fav && hex(fav.color)) || "#c0392b", c2 = (fav && hex(fav.color2) && fav.color2.toLowerCase() !== c1.toLowerCase() ? fav.color2 : "#ffffff");
  const kt = kitMascota();   // como imagen no carga el escudo externo: usa el número
  let svg = animalSVG(mascota.mascota.especie || "perro", estado, c1, c2, kt ? { ...kt, logo: "" } : null);
  if (!/xmlns=/.test(svg)) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); return img;
}

// si el fondo es "el estadio de tu club", vuelve a pedir la foto (corrige fotos viejas que no eran del estadio)
let fondoRevisado = false;
async function revisarFondoClub() {
  if (fondoRevisado || !tema || !tema.fondo || tema.fondo.tipo !== "club") return;
  fondoRevisado = true;
  try {
    const d = await cargarEstadios();
    if (d && d.club && d.club.foto && d.club.foto !== tema.fondo.foto) {
      tema.fondo = { tipo: "club", foto: d.club.foto, nombre: d.club.nombre, credito: d.club.credito };
      aplicarDiseno(); guardarTema();
    }
  } catch (e) {}
}

const conexion = $("nexo-conexion");
function actualizarConexion() {
  conexion.hidden = navigator.onLine !== false;
}
actualizarConexion();
window.addEventListener("offline", actualizarConexion);
window.addEventListener("online", () => {
  actualizarConexion();
  if (token && !listo) void cargar();
  else if (token) void bjContar();
});
cargar();
bindBetaAccess(message => {
  salirLocal();
  mostrarLogin(message);
}, next => {
  guardarSesion(next);
  history.replaceState(null,"","#inicio");
  location.reload();
}).then(() => {
  if (listo && rutasArchivadas.has(vista)) irA(vista);
  if (listo && vista === "normal") bitacora.enter();
  if (listo && vista === "comunidad") ownStories.enter();
  if (listo && vista === "avisos") pushCenter.enter();
  if (listo && vista === "configuracion") pintarConfiguracion();
}).catch(() => {});
