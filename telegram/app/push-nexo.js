function vapidBytes(value) {
  const base = value.replace(/-/g,"+").replace(/_/g,"/");
  const decoded = atob(base.padEnd(Math.ceil(base.length / 4) * 4,"="));
  return Uint8Array.from(decoded,char => char.charCodeAt(0));
}

const time = value => value == null ? "" : [Math.floor(value/60), value%60].map(n=>String(n).padStart(2,"0")).join(":");
const minutes = value => /^\d\d:\d\d$/.test(value) ? value.split(":").reduce((a,n)=>a*60+Number(n),0) : null;
const storageKey = "nexo-push-dispositivo";
const statuses = {
  programada:"Programada", procesando:"En proceso de envío", aceptada:"Aceptada por el proveedor",
  procesada_sin_respuesta:"Procesada con la versión anterior. Respuesta del proveedor sin registrar",
  reintento:"En espera de reintento", fallida:"Envío fallido",
  expirada:"El proveedor retiró la suscripción", vencida:"Venció en la cola",
  suscripcion_cambio:"El dispositivo cambió de suscripción antes del envío",
  sin_suscripcion:"El dispositivo ya no está suscrito", silencio:"En espera por el horario de silencio",
};

function matchesVapid(subscription, publicKey) {
  const key = subscription?.options?.applicationServerKey;
  if (!key || !publicKey) return null;
  const actual = new Uint8Array(key);
  const desired = vapidBytes(publicKey);
  return actual.length === desired.length && desired.every((byte,i) => actual[i] === byte);
}

async function fingerprint(subscription) {
  const data = subscription?.toJSON();
  if (!data?.endpoint || !data.keys?.p256dh || !data.keys?.auth) return null;
  const serialized = [data.endpoint,data.keys.p256dh,data.keys.auth].join("\n");
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(serialized));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}

function workerDiagnostics(worker) {
  if (!worker?.postMessage) return Promise.resolve(null);
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = value => { clearTimeout(timeout); channel.port1.close(); resolve(value); };
    const timeout = setTimeout(() => finish(null),900);
    channel.port1.onmessage = ({data}) => finish(data);
    worker.postMessage({ type:"nexo:push-diagnostico" },[channel.port2]);
  });
}

export function mountPush(root, api, { deviceName, social, navigate, openMatch }) {
  const find = name => root.querySelector("#np-" + name);
  const form = find("preferencias"), devices = find("lista"), status = find("estado");
  const dialog = document.getElementById("np-destino");
  const linkBlock = document.getElementById("np-enlace-bloque");
  const link = document.getElementById("np-enlace");
  const details = (title, summary, secondary = "") => {
    linkBlock.hidden = true;
    link.removeAttribute("href");
    dialog.querySelector("h2").textContent = title;
    document.getElementById("np-publicacion-texto").textContent = summary;
    document.getElementById("np-comentario-texto").textContent = secondary;
    if (!dialog.open) dialog.showModal();
  };
  const route = (accion, data) => api("push_nexo",{accion,...data});
  const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const browserId = () => { try { return localStorage.getItem(storageKey); } catch { return null; } };
  function detach() {
    const id = browserId();
    try { localStorage.removeItem(storageKey); } catch {}
    return id;
  }
  let state, diagnostic, busy = false, generation = 0;

  function renderDiagnostics(registration, subscription, vapid, workerInfo) {
    const accountZone = state.zona;
    const fmt = value => value ? new Intl.DateTimeFormat("es-MX",{
      dateStyle:"short",timeStyle:"medium",timeZone:accountZone,
    }).format(new Date(value)) : "sin registro";
    const permission = supported() ? {granted:"permitidas",denied:"bloqueadas",default:"sin decidir"}[Notification.permission]
      : "no disponibles";
    find("navegador").textContent = "Permiso del navegador: "+permission+". Service Worker: "
      + (workerInfo?.version || (registration?.active ? "activo, versión sin identificar" : "sin activar"))
      + (registration?.waiting ? " · actualización pendiente." : ".")
      + (subscription ? " VAPID: "+(vapid === null ? "sin verificar." : vapid ? "coincide." : "requiere renovar.") : " Sin suscripción local.");
    find("registro").textContent = diagnostic?.suscrito
      ? "Última suscripción en Nexo: "+fmt(diagnostic.suscrito_en)+". "
        +(diagnostic.coincide ? "Coincide con este navegador." : "Registra de nuevo este dispositivo para sincronizar la suscripción.")
      : diagnostic?.suscrito_en ? "Última suscripción en Nexo: "+fmt(diagnostic.suscrito_en)+". El dispositivo está desactivado."
        : "Este navegador todavía no tiene una suscripción registrada en Nexo.";
    find("horario").textContent = "Zona horaria: "+accountZone+". Horario de silencio: "
      + (state.desde == null ? "desactivado." : time(state.desde)+" a "+time(state.hasta)+".")
      + (diagnostic?.silencio ? " Ahora está activo." : "");
    const test = diagnostic?.prueba;
    find("cola").textContent = test ? (statuses[test.estado] || "Estado sin identificar")+". Programada: "
      +fmt(test.programada)+". Último intento: "+fmt(test.intento)+(test.http ? " · HTTP "+test.http : "")+"."
      : "Todavía no hay una prueba para este dispositivo.";
    const receipt = workerInfo?.prueba;
    find("recepcion").textContent = test && receipt?.id === test.id
      ? ({ mostrada:"El dispositivo recibió la prueba y solicitó mostrarla al sistema.",
        error_alerta:"El dispositivo recibió la prueba, pero falló al mostrarla.",
        abierta:"La prueba se abrió desde la notificación." }[receipt.estado] || "")+" "+fmt(receipt.fecha)
      : test ? "Recepción en este dispositivo pendiente de confirmación." : "";
    find("diagnostico").hidden = false;
  }

  function button(label, action) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = label;
    control.onclick = action;
    return control;
  }

  async function load(current) {
    find("prueba").hidden = find("inmediata").hidden = true;
    find("activar").hidden = true;
    find("dispositivo").textContent = "Comprobando este dispositivo…";
    const response = await route("estado");
    if (generation !== current) return;
    state = response;
    const id = browserId();
    const here = state.dispositivos.some(item => item.id === id);
    const registration = supported() ? await navigator.serviceWorker.getRegistration() : null;
    const subscription = await registration?.pushManager.getSubscription();
    const vapid = matchesVapid(subscription, state.llave);
    const [check, workerInfo] = await Promise.all([
      id ? route("diagnostico",{id,huella:await fingerprint(subscription)}) : null,
      workerDiagnostics(registration?.active),
    ]);
    if (generation !== current) return;
    diagnostic = check;
    const configuredHere = here && check?.coincide && Boolean(subscription) && vapid !== false
      && (subscription.expirationTime == null || subscription.expirationTime > Date.now()) && Notification.permission === "granted";
    const denied = supported() && Notification.permission === "denied";
    const test = find("prueba");
    const enable = find("activar");
    enable.hidden = !supported() || configuredHere || denied;
    enable.textContent = here || diagnostic?.suscrito_en ? "Registrar de nuevo este dispositivo" : "Activar en este dispositivo";
    test.hidden = !state.envio || !configuredHere;
    find("inmediata").hidden = test.hidden;
    find("dispositivo").textContent = configuredHere ? "Este dispositivo está registrado y tiene permiso."
      : denied ? "Las notificaciones están bloqueadas. Permítelas en los ajustes del sitio y pulsa Actualizar."
      : here ? "Revisa el permiso del navegador o registra de nuevo este dispositivo."
      : supported() ? "Este dispositivo aún no está registrado." : "Este navegador no ofrece Web Push. En iPhone, abre Nexo desde la pantalla de inicio.";
    find("envio").textContent = state.envio ? "" : "El envío todavía no está habilitado.";
    devices.replaceChildren();
    for (const item of state.dispositivos) {
      const row = document.createElement("div");
      row.className = "reacciones";
      const name = document.createElement("b");
      name.textContent = item.id === browserId() ? item.nombre + " · este dispositivo" : item.nombre;
      row.append(name,button("Desactivar",() => run(async active => {
        await route("baja",{ id:item.id });
        if (active !== generation) return;
        if (item.id === browserId() && supported()) {
          detach();
          const registration = await navigator.serviceWorker.getRegistration();
          const subscription = await registration?.pushManager.getSubscription();
          await subscription?.unsubscribe().catch(() => {});
        }
        await load(active);
        if (active === generation) status.textContent = "Dispositivo desactivado.";
      })));
      devices.append(row);
    }
    for (const input of form.querySelectorAll("[name=tipo]")) input.checked = state.tipos.includes(input.value);
    const extra = find("eventos");
    extra.hidden = !state.eventos;
    for (const input of extra.querySelectorAll("[name=tipo]")) input.disabled = !state.eventos;
    find("silencio").checked = state.desde != null;
    find("horas").hidden = state.desde == null;
    find("desde").value = time(state.desde);
    find("hasta").value = time(state.hasta);
    find("zona").value = state.zona;
    form.hidden = false;
    renderDiagnostics(registration, subscription, vapid, workerInfo);
  }

  async function run(task) {
    if (busy) return;
    const current = generation;
    busy = true;
    root.setAttribute("aria-busy","true");
    status.textContent = "";
    try { await task(current); }
    catch (error) {
      if (current === generation) {
        if (find("dispositivo").textContent === "Comprobando este dispositivo…") {
          find("dispositivo").textContent = "No se pudo confirmar el registro. Pulsa Actualizar.";
        }
        status.textContent = error.message || "No se pudo completar la operación.";
      }
    } finally {
      if (current === generation) {
        busy = false;
        root.removeAttribute("aria-busy");
      }
    }
  }

  find("activar").onclick = () => run(async current => {
    if (!state || !supported()) return;
    const permission = await Notification.requestPermission();
    if (current !== generation) return;
    if (permission !== "granted") throw new Error("Permite las notificaciones en los ajustes del dispositivo.");
    const registration = await navigator.serviceWorker.getRegistration();
    if (current !== generation) return;
    if (!registration?.active) throw new Error("Abre Nexo de nuevo para terminar la instalación.");
    let sub = await registration.pushManager.getSubscription();
    const desiredKey = vapidBytes(state.llave);
    if (sub && (matchesVapid(sub,state.llave) === false || diagnostic?.prueba?.estado === "expirada"
      || (sub.expirationTime != null && sub.expirationTime <= Date.now()))) {
      await sub.unsubscribe();
      sub = await registration.pushManager.getSubscription();
      if (sub) throw new Error("No se pudo renovar la suscripción. Revisa los permisos del sitio.");
    }
    if (!sub) sub = await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:desiredKey});
    if (current !== generation) return;
    const id = browserId() || crypto.randomUUID();
    try { localStorage.setItem(storageKey,id); } catch { throw new Error("Permite el almacenamiento del sitio para identificar este dispositivo."); }
    await route("alta",{ id,nombre:deviceName(),...sub.toJSON() });
    if (current !== generation) return;
    await load(current);
    if (current === generation) status.textContent = "Dispositivo guardado.";
  });
  function testNotification(demora) {
    return run(async current => {
      const registration = await navigator.serviceWorker.getRegistration();
      const sub = await registration?.pushManager.getSubscription();
      const huella = await fingerprint(sub);
      if (!huella || Notification.permission !== "granted") throw new Error("Comprueba el permiso y registra este dispositivo.");
      if (current !== generation) return;
      await route("programar",{id:browserId(),huella,demora});
      if (current !== generation) return;
      find("diagnostico").open = true;
      status.textContent = demora ? "Prueba programada en 30 segundos. Puedes cerrar Nexo."
        : "Consulta el diagnóstico para comprobar el resultado del intento.";
      await load(current);
    });
  }
  find("prueba").onclick = () => testNotification(30);
  find("inmediata").onclick = () => testNotification(0);
  find("silencio").onchange = () => { find("horas").hidden = !find("silencio").checked; };
  form.onsubmit = event => {
    event.preventDefault();
    void run(async current => {
      const silencio = find("silencio").checked;
      const desde = silencio ? minutes(find("desde").value) : null;
      const hasta = silencio ? minutes(find("hasta").value) : null;
      if (silencio && (desde == null || hasta == null || desde === hasta)) throw new Error("Elige dos horas distintas para el silencio.");
      await route("preferencias",{ tipos:new FormData(form).getAll("tipo"), zona:find("zona").value, desde, hasta });
      if (current === generation) status.textContent = "Preferencias guardadas.";
    });
  };
  find("actualizar").onclick = find("verificar").onclick = () => run(load);
  dialog.querySelector("button").onclick = () => dialog.close();

  return {
    detach,
    subscriptionChanged() {
      if (document.documentElement.dataset.pushNexo !== "1" || !browserId()) return;
      // Renovar exige consentimiento. No reasociar una suscripción antigua a otro usuario.
      find("prueba").hidden = find("inmediata").hidden = true;
      status.textContent = "Cambió la suscripción. Pulsa Actualizar para comprobar el registro.";
      if (!root.hidden && !form.hidden) find("dispositivo").textContent = "Registro pendiente de comprobar.";
    },
    enter() {
      if (document.documentElement.dataset.pushNexo !== "1") return;
      root.hidden = false;
      void run(load);
    },
    async openTarget(id) {
      const current = generation;
      try {
        const destination = await route("destino",{id});
        if (current !== generation) return;
        if (destination.tipo === "resultado") return openMatch(destination.ruta, destination.id);
        if (destination.tipo === "cuenta") {
          navigate("configuracion");
          return details("Seguridad de la cuenta", "Se actualizó la contraseña de tu cuenta de Nexo.");
        }
        if (destination.tipo === "noticia") {
          const url = new URL(destination.enlace);
          if (url.protocol !== "https:" || url.username || url.password || url.port
            || !/^(www|espndeportes)\.espn\.com(\.mx)?$/.test(url.hostname)) throw new Error("Destino no disponible.");
          navigate("equipo");
          details("Noticia de tu equipo", destination.titulo);
          link.href = url.href;
          linkBlock.hidden = false;
          return;
        }
        void api("bandeja_leer",{id:"social:"+id}).catch(()=>{});
        if (destination.tipo === "solicitudes") return social.requests();
        if (destination.tipo === "perfil") return social.person(destination.perfil);
        if (destination.tipo === "comentario") {
          navigate("comunidad");
          details(destination.respuesta ? "Respuesta" : "Comentario", destination.texto, destination.comentario);
        }
      } catch {
        if (current === generation) navigate("avisos");
      }
    },
    reset() {
      generation++;
      state = null;
      diagnostic = null;
      busy = false;
      root.hidden = form.hidden = true;
      find("diagnostico").open = false;
      devices.replaceChildren();
      status.textContent = "";
      root.removeAttribute("aria-busy");
      if (dialog.open) dialog.close();
      linkBlock.hidden = true;
      link.removeAttribute("href");
      document.getElementById("np-publicacion-texto").textContent = "";
      document.getElementById("np-comentario-texto").textContent = "";
    },
  };
}
