import { commentThread } from "./post-comments.js";

function node(tag, text = "", className = "") {
  const child = document.createElement(tag);
  child.textContent = text;
  child.className = className;
  return child;
}

function button(label, handler) {
  const control = node("button", label);
  control.type = "button";
  control.onclick = handler;
  return control;
}

export function mountReports(dialog, api) {
  const form = dialog.querySelector("form");
  const status = form.querySelector("[role=status]");
  const send = form.querySelector("[type=submit]");
  let target, revision = 0;
  form.querySelector("[data-cerrar]").onclick = () => dialog.close();
  form.onsubmit = async event => {
    event.preventDefault();
    if (!target || send.disabled) return;
    const current = revision;
    const data = new FormData(form);
    send.disabled = true;
    status.hidden = false;
    status.textContent = "Enviando…";
    try {
      await api("social_reporte", { ...target, motivo:data.get("motivo"), detalle:data.get("detalle") });
      if (current !== revision) return;
      target = null;
      status.textContent = "Reporte enviado.";
    } catch (error) {
      if (current !== revision) return;
      status.textContent = error.message;
      send.disabled = false;
    }
  };
  return {
    open(tipo, id) {
      revision++;
      target = { tipo, id };
      form.reset();
      status.hidden = true;
      send.disabled = false;
      if (!dialog.open) dialog.showModal();
    },
    reset() {
      revision++;
      target = null;
      form.reset();
      status.textContent = "";
      if (dialog.open) dialog.close();
    },
  };
}

export function mountSocial(root, { api, goProfile, report, invalidateFeed, setOwnLayout, showPhoto }) {
  const find = part => root.querySelector("#nx-social-" + part);
  const summary = find("resumen"), section = find("secciones"), mode = find("modo"), list = find("lista");
  const status = find("estado"), config = find("privacidad"), form = find("config"), search = find("busqueda");
  const more = find("mas"), mod = find("mod"), modMode = find("mod-modo"), modList = find("mod-lista");
  const alias = find("alias"), aliasPreview = find("alias-vista"), aliasStatus = find("alias-estado");
  const aliasValue = () => alias.value.trim().toLowerCase();
  let revision = 0, sequence = 0, moderation = 0, current, cursor, query, busy, requested;

  function message(text = "") {
    status.textContent = text;
    status.hidden = !text;
  }

  function aliasFeedback(text = "", invalid = false) {
    aliasStatus.textContent = text;
    aliasStatus.hidden = !text;
    if (invalid) alias.setAttribute("aria-invalid", "true");
    else alias.removeAttribute("aria-invalid");
  }

  function refreshAliasPreview() {
    const value = aliasValue();
    aliasPreview.textContent = value ? "@" + value.slice(0, 24) : "@…";
    aliasFeedback();
  }

  function group(parent, ...actions) {
    const controls = node("div", "", "reacciones");
    controls.append(...actions);
    parent.append(controls);
  }

  function saveAction(control, action, data, complete) {
    const active = revision;
    control.disabled = true;
    message();
    return api(action, data).then(result => {
      if (active === revision) return complete(result);
    }).catch(error => {
      if (active === revision) message(error.message);
    }).finally(() => { control.disabled = false; });
  }

  function postCard(post, comments) {
    const card = node("article", "", "msg");
    const name = node("b", post.mio ? "Tú" : post.autor);
    card.append(name);
    if (post.texto) card.append(node("p", post.texto));
    if (post.tiene_foto) {
      const image=node("img","","nx-foto-publicacion");
      image.alt="Foto adjunta a la publicación";
      card.append(image);
      showPhoto?.(image,post.id);
    }
    if (post.enlace && /^https:\/\//.test(post.enlace)) {
      const link = node("a", "Abrir enlace", "ir");
      link.href = post.enlace;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      card.append(link);
    }
    if (comments) card.append(commentThread(api, post.id, null, { report, openProfile:person }));
    if (!post.mio && current.permisos.includes("social_reportar")) {
      group(card, button("Reportar publicación", () => report("publicacion", post.id)));
    }
    return card;
  }

  function row(profile, type) {
    const item = node("article", "", "msg");
    item.append(node("b", profile.nombre), node("p", "@" + profile.alias));
    const buttons = [];
    if (type !== "bloqueados") buttons.push(button("Ver perfil", () => person(profile.id)));
    if (type === "solicitudes" && current.permisos.includes("social_solicitudes")) {
      for (const [action,label] of [["aceptar","Aceptar"],["rechazar","Rechazar"]]) {
        buttons.push(button(label, e => saveAction(e.currentTarget, "social_responder", { id:profile.id, modo:action }, () => {
          invalidateFeed();
          return load();
        })));
      }
    }
    if (type === "bloqueados" && current.permisos.includes("social_bloquear")) {
      buttons.push(button("Desbloquear", e => saveAction(e.currentTarget, "social_bloqueo",
        { id:profile.id, modo:"desbloquear" }, () => { invalidateFeed(); return load(); })));
    }
    if (buttons.length) group(item, ...buttons);
    return item;
  }

  async function load(append = false) {
    const profile = current?.perfil;
    if (!profile) return;
    const type = current.mio ? mode.value : "publicaciones";
    if (append && (!cursor || busy)) return;
    const call = ++sequence, active = revision;
    search.hidden = type !== "buscar";
    if (!append) { list.replaceChildren(); cursor = null; }
    more.hidden = !cursor;
    message();
    if (type === "buscar" && !query) return;
    if (type === "publicaciones" && !profile.puede_ver) return;
    busy = more.disabled = true;
    message("Cargando…");
    try {
      const args = type === "publicaciones"
        ? { modo:"perfil", perfil:profile.id, cursor:append ? cursor : undefined }
        : { modo:type, consulta:query, despues:append ? cursor : undefined };
      const data = await api(type === "publicaciones" ? "publicaciones_nexo" : "social_personas", args);
      if (call !== sequence || active !== revision) return;
      list.append(...data.lista.map(item => type === "publicaciones" ? postCard(item,data.comentarios) : row(item,type)));
      if (!append && !data.lista.length) {
        list.append(node("p", type === "publicaciones" ? "Todavía no hay publicaciones visibles." : "No hay personas en esta lista.", "empty"));
      }
      cursor = data.siguiente;
      more.hidden = !cursor;
      message();
    } catch (error) {
      if (call === sequence && active === revision) message(error.message);
    } finally {
      if (call === sequence && active === revision) busy = more.disabled = false;
    }
  }

  async function loadModeration() {
    if (!mod.open || mod.hidden) return;
    const request = ++moderation, active = revision;
    modList.replaceChildren(node("p", "Cargando reportes…"));
    try {
      const { lista } = await api("social_moderacion", { modo:modMode.value });
      if (request !== moderation || active !== revision) return;
      modList.replaceChildren();
      for (const item of lista) {
        const card = node("article", "", "msg");
        card.append(node("b", item.tipo + " · " + item.motivo), node("p", item.detalle || ""), node("p", item.muestra || ""));
        const controls = [];
        if (item.estado === "pendiente") {
          controls.push(button("Descartar", event => moderate(event.currentTarget,item.id,"descartado")));
          if (!item.oculto) controls.push(button("Ocultar", event => moderate(event.currentTarget,item.id,"ocultado")));
        } else if (item.oculto) {
          controls.push(button("Restaurar visibilidad", event => moderate(event.currentTarget,item.id,"restaurado")));
        }
        if (controls.length) group(card, ...controls);
        modList.append(card);
      }
      if (!lista.length) modList.append(node("p", "No hay reportes en esta lista."));
    } catch (error) {
      if (request === moderation && active === revision) modList.replaceChildren(node("p", error.message));
    }
  }

  function moderate(control, id, decision) {
    return saveAction(control, "social_moderar", { id, modo:decision }, () => {
      invalidateFeed();
      if (mode.value === "publicaciones") void load();
      return loadModeration();
    });
  }

  function render() {
    const { mio, perfil, permisos } = current;
    setOwnLayout(mio);
    config.hidden = !mio || !permisos.includes("social_perfil");
    section.hidden = !mio || !perfil;
    mod.hidden = !mio || !permisos.includes("social_moderar");
    summary.replaceChildren();
    if (!perfil) {
      summary.append(node("p", "Configura tu perfil social para publicar y seguir personas."));
      if (!config.hidden) config.open = true;
      return;
    }
    if (mio) {
      alias.value = perfil.alias;
      refreshAliasPreview();
      find("privado").checked = perfil.privado;
      find("descubrible").checked = perfil.descubrible;
    }
    const card = node("section", "", "msg");
    if (!mio) {
      for (const [kind,style] of [["portada","nx-foto-publicacion"],["foto","nx-avatar-social"]]) {
        if (!perfil.puede_ver || !/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(perfil[kind] || "")) continue;
        const image=node("img","",style);
        image.alt="";
        image.src=perfil[kind];
        card.append(image);
      }
      card.append(node("h2", perfil.nombre));
    }
    card.append(node("b", "@" + perfil.alias), node("p", perfil.privado ? "Perfil privado" : "Perfil visible en Comunidad"));
    if (perfil.puede_ver && perfil.seguidores != null) {
      card.append(node("p", `${perfil.seguidores} seguidores · ${perfil.seguidos} seguidos`));
    }
    if (perfil.bio) card.append(node("p", perfil.bio));
    if (!mio && !perfil.puede_ver) card.append(node("p", "Solo los seguidores aprobados pueden ver sus publicaciones."));
    if (!mio) {
      const buttons = [button("Mi perfil", () => person())];
      if (permisos.includes("social_seguir")) {
        const active = ["pendiente","aceptado"].includes(perfil.seguimiento);
        const label = { pendiente:"Cancelar solicitud", aceptado:"Dejar de seguir" }[perfil.seguimiento]
          || (perfil.privado ? "Solicitar seguimiento" : "Seguir");
        buttons.push(button(label, e => saveAction(e.currentTarget, "social_seguimiento",
          { id:perfil.id, modo:active ? "dejar" : "seguir" }, () => { invalidateFeed(); return open(perfil.id); })));
      }
      if (permisos.includes("social_bloquear")) {
        buttons.push(button("Bloquear", e => {
          if (!window.confirm("¿Bloquear este perfil? Los seguimientos entre ambas cuentas se retirarán.")) return;
          return saveAction(e.currentTarget, "social_bloqueo", { id:perfil.id, modo:"bloquear" },
            () => { invalidateFeed(); return open(); });
        }));
      }
      if (permisos.includes("social_reportar")) buttons.push(button("Reportar perfil", () => report("perfil", perfil.id)));
      group(card, ...buttons);
    }
    summary.append(card);
  }

  async function open(id, initialMode = "publicaciones") {
    const active = ++revision;
    current = cursor = query = null;
    busy = more.disabled = false;
    root.hidden = section.hidden = config.hidden = mod.hidden = search.hidden = more.hidden = true;
    summary.replaceChildren(); list.replaceChildren(); modList.replaceChildren();
    mode.value = initialMode;
    root.hidden = false;
    setOwnLayout(!id);
    message("Cargando perfil…");
    try {
      current = null;
      const result = await api("social_perfil_leer", { id });
      if (active !== revision) return;
      current = result;
      message();
      render();
      await load();
      if (active === revision) void loadModeration();
    } catch (error) {
      if (active !== revision) return;
      message(error.message);
      if (id) summary.append(button("Mi perfil", () => person()));
      else summary.append(button("Reintentar", () => open()));
    }
  }

  function person(id, initialMode) {
    requested = true;
    goProfile();
    requested = false;
    return open(id, initialMode);
  }

  search.onsubmit = event => {
    event.preventDefault();
    query = find("consulta").value.toLowerCase().trim().replace(/^@/, "");
    void load();
  };
  mode.onchange = () => { void load(); };
  more.onclick = () => load(true);
  mod.ontoggle = modMode.onchange = () => loadModeration();
  alias.oninput = refreshAliasPreview;
  form.onsubmit = async event => {
    event.preventDefault();
    const control = form.querySelector("[type=submit]");
    if (control.disabled) return;
    const consulta = aliasValue();
    if (!/^[a-z0-9_]{3,24}$/.test(consulta)) {
      aliasFeedback("Usa de 3 a 24 letras sin acentos, números o guiones bajos.", true);
      alias.focus();
      return;
    }
    const active = revision;
    control.disabled = true;
    aliasFeedback("Comprobando y guardando…");
    try {
      await api("social_perfil_guardar", {
        consulta, privado:find("privado").checked, descubrible:find("descubrible").checked,
      });
      if (active !== revision) return;
      invalidateFeed();
      config.open = false;
      await open();
      if (revision === active + 1 && current?.perfil) message("Privacidad y nombre de usuario guardados.");
    } catch (error) {
      if (active !== revision) return;
      aliasFeedback(error.message, error.status === 409);
      if (error.status === 409) alias.focus();
    } finally {
      control.disabled = false;
    }
  };

  return {
    enter() { if (root.hidden && !requested) void open(); },
    person,
    search() { return person(undefined, "buscar"); },
    requests() { return person(undefined, "solicitudes"); },
    reset() {
      revision++;
      current = cursor = query = null;
      root.hidden = true;
      form.reset();
      refreshAliasPreview();
      summary.replaceChildren(); list.replaceChildren(); modList.replaceChildren();
      message();
      setOwnLayout(true);
    },
  };
}
