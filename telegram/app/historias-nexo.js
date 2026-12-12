export function mountStories(root, api, openProfile) {
  const form = root.querySelector("form"), list = root.querySelector("#nx-historias-lista");
  const status = root.querySelector("[role=status]"), field = form.querySelector("textarea");
  const scope = form.querySelector("select"), send = form.querySelector("[type=submit]");
  const call = (accion, data) => api("interacciones", { accion, ...data });
  let generation = 0, busy = false, pending, expiryTimer;

  function element(tag, text) {
    const child = document.createElement(tag);
    child.textContent = text;
    return child;
  }

  async function load(current) {
    const data = await call("historias");
    if (current !== generation) return;
    form.hidden = !data.permisos.includes("publicar");
    list.replaceChildren();
    clearTimeout(expiryTimer);
    let nearestExpiry = Infinity;
    for (const story of data.historias) {
      const date = new Date(new Date(story.creada).valueOf() + 864e5);
      if (date <= Date.now()) continue;
      nearestExpiry = Math.min(nearestExpiry,date.valueOf());
      const card = element("article","");
      card.className = "msg";
      card.append(element("b", story.mia ? "Tu historia" : story.nombre), element("p",story.texto));
      const expiry = element("time","Vence " + date.toLocaleString("es-MX", { dateStyle:"short", timeStyle:"short" }));
      expiry.dateTime = date.toISOString();
      card.append(expiry);
      if (!story.mia || data.permisos.includes("archivar")) {
        const button = element("button",story.mia ? "Archivar historia" : "Ver perfil");
        button.type = "button";
        button.onclick = () => story.mia ? run(async active => {
          await call("archivar",{ id:story.id });
          if (active === generation) await load(active);
        }) : openProfile(story.perfil);
        const controls = element("div","");
        controls.className = "reacciones";
        controls.append(button);
        card.append(controls);
      }
      list.append(card);
    }
    if (!list.childElementCount) list.append(element("p","No hay historias vigentes."));
    if (Number.isFinite(nearestExpiry)) {
      expiryTimer = setTimeout(() => run(load),Math.max(1000,nearestExpiry-Date.now()+500));
    }
  }

  async function run(work) {
    if (busy) return;
    busy = send.disabled = true;
    const current = generation;
    status.textContent = "Cargando…";
    try {
      await work(current);
      if (current === generation && status.textContent === "Cargando…") status.textContent = "";
    } catch (error) {
      if (current === generation) {
        if (error.status === 403) root.hidden = true;
        status.textContent = error.message;
      }
    } finally {
      if (current === generation) busy = send.disabled = false;
    }
  }

  form.onsubmit = event => {
    event.preventDefault();
    const input = { texto:field.value.trim(), visibilidad:scope.value };
    if (!input.texto) { status.textContent = "Escribe el texto de tu historia."; return; }
    const key = JSON.stringify(input);
    if (pending?.key !== key) pending = { key, id:crypto.randomUUID() };
    void run(async current => {
      await call("publicar",{...input,id:pending.id});
      if (current !== generation) return;
      form.reset();
      pending = null;
      await load(current);
      if (current === generation) status.textContent = "Historia publicada por 24 horas.";
    });
  };
  return {
    enter() {
      if (document.documentElement.dataset.interacciones !== "1") return;
      root.hidden = false;
      void run(load);
    },
    reset() {
      generation++;
      clearTimeout(expiryTimer);
      busy = send.disabled = false;
      pending = null;
      root.hidden = form.hidden = true;
      form.reset();
      list.replaceChildren();
      status.textContent = "";
    },
  };
}
