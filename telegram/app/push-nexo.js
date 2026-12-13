function vapidBytes(value) {
  const base = value.replace(/-/g,"+").replace(/_/g,"/");
  const decoded = atob(base.padEnd(Math.ceil(base.length / 4) * 4,"="));
  return Uint8Array.from(decoded,char => char.charCodeAt(0));
}

const time = value => value == null ? "" : [Math.floor(value/60), value%60].map(n=>String(n).padStart(2,"0")).join(":");
const minutes = value => /^\d\d:\d\d$/.test(value) ? value.split(":").reduce((a,n)=>a*60+Number(n),0) : null;
const storageKey = "nexo-push-dispositivo";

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
  let state, busy = false, generation = 0;

  function button(label, action) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = label;
    control.onclick = action;
    return control;
  }

  async function load(current) {
    const response = await route("estado");
    if (generation !== current) return;
    state = response;
    const here = state.dispositivos.some(item => item.id === browserId());
    const registration = supported() ? await navigator.serviceWorker.getRegistration() : null;
    const subscription = await registration?.pushManager.getSubscription();
    if (generation !== current) return;
    const configuredHere = here && Boolean(subscription) && Notification.permission === "granted";
    const test = find("prueba");
    const enable = find("activar");
    enable.hidden = !supported() || configuredHere;
    test.hidden = !state.envio || !configuredHere;
    find("dispositivo").textContent = configuredHere ? "Este dispositivo está registrado y tiene permiso."
      : here ? "Este dispositivo está registrado. Revisa los permisos del sistema."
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
  }

  async function run(task) {
    if (busy) return;
    const current = generation;
    busy = true;
    root.setAttribute("aria-busy","true");
    status.textContent = "";
    try { await task(current); }
    catch (error) {
      if (current === generation) status.textContent = error.message || "No se pudo completar la operación.";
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
    const currentKey = sub?.options.applicationServerKey && new Uint8Array(sub.options.applicationServerKey);
    if (currentKey && (currentKey.length !== desiredKey.length || !desiredKey.every((byte,i) => currentKey[i] === byte))) {
      throw new Error("Este navegador usa una suscripción anterior. Restablécela desde los ajustes del sitio antes de activar Nexo.");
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
  find("prueba").onclick = () => run(async current => {
    await route("prueba",{id:browserId()});
    if (current === generation) status.textContent = "Prueba programada. Cierra Nexo y espera el aviso. Se respeta el horario de silencio.";
  });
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
  find("actualizar").onclick = () => run(load);
  dialog.querySelector("button").onclick = () => dialog.close();

  return {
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
      busy = false;
      root.hidden = form.hidden = true;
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
