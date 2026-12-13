import { commentThread } from "./post-comments.js";

export function mountPermanentPosts(root, api, socialActions = {}) {
  const find = part => root.querySelector("#nx-posts-" + part);
  const form = find("form"), field = find("texto"), link = find("enlace"), scope = find("visibilidad");
  const list = find("lista"), more = find("cargar"), refresh = find("recargar");
  const send = find("enviar"), cancel = find("cancelar"), status = find("estado");
  const photo = find("foto"), photoField = find("foto-campo");
  const filters = find("filtro"), mode = find("modo");
  let cursor, editing, requestKey, permissions, busy, refreshPending, generation = 0;
  let social = false;
  const date = new Intl.DateTimeFormat("es-MX", { dateStyle:"medium", timeStyle:"short" });

  function message(text = "") {
    status.textContent = text;
    status.hidden = !text;
  }

  function resetEditor() {
    editing = requestKey = null;
    form.reset();
    photoField.hidden = !social || document.documentElement.dataset.betaFotos !== "1";
    form.hidden = !permissions?.includes("publicar_permanente");
    send.textContent = "Publicar";
    cancel.hidden = true;
  }

  function node(tag, text = "", className = "") {
    const child = document.createElement(tag);
    child.className = className;
    child.textContent = text;
    return child;
  }

  function action(label, handler) {
    const button = node("button", label);
    button.type = "button";
    button.onclick = handler;
    return button;
  }

  function card(post, comments) {
    const article = node("article", "", "msg" + (post.mio ? " mio" : ""));
    const head = node("header", "", "cabeza");
    const author = node("div", "", "quien-pub");
    const time = node("time", date.format(new Date(post.creada)));
    time.dateTime = post.creada;
    const name = social && post.autor_id && !post.mio
      ? action(post.autor, () => socialActions.openProfile(post.autor_id)) : node("b", post.mio ? "Tú" : post.autor);
    author.append(name, time);
    if (post.visibilidad === "privada") author.append(node("small", "Solo tú"));
    head.append(author);
    article.append(head);
    if (post.texto) article.append(node("p", post.texto));
    if (post.tiene_foto) {
      const image = node("img", "", "nx-foto-publicacion");
      image.alt = "Foto adjunta a la publicación";
      article.append(image);
      socialActions.showPhoto?.(image,post.id);
    }
    if (post.enlace && /^https:\/\//.test(post.enlace)) {
      const url = node("a", "Abrir enlace", "ir");
      url.href = post.enlace;
      url.target = "_blank";
      url.rel = "noopener noreferrer";
      article.append(url);
    }
    const controls = node("div", "", "reacciones");
    if (post.reaccion?.habilitada) {
      const counter = action(`Me gusta · ${post.reaccion.total}`, async event => {
        const button = event.currentTarget, current = generation;
        button.disabled = true;
        try {
          await api("interacciones",{ accion:"reaccionar", id:post.id, activa:!post.reaccion.mia });
          if (current === generation) await load();
        } catch (error) {
          if (current === generation) message(error.message);
        } finally { button.disabled = false; }
      });
      counter.setAttribute("aria-pressed",String(post.reaccion.mia));
      controls.append(counter);
    } else if (post.reaccion?.total) {
      controls.append(node("span", `Me gusta · ${post.reaccion.total}`));
    }
    if (post.mio && permissions.includes("editar_publicacion")) controls.append(action("Editar", () => {
      editing = post;
      form.hidden = false;
      field.value = post.texto;
      photo.value = "";
      photoField.hidden = true;
      link.value = post.enlace || "";
      scope.value = post.visibilidad;
      send.textContent = "Guardar cambios";
      cancel.hidden = false;
      field.focus();
    }));
    if (post.mio && permissions.includes("archivar_publicacion")) controls.append(action("Archivar", async event => {
      if (!window.confirm("¿Archivar esta publicación? Se conservará en el historial interno.")) return;
      const button = event.currentTarget, current = generation;
      button.disabled = true;
      try {
        await api("archivar_publicacion", { id:post.id, version:post.version });
        if (current !== generation) return;
        if (editing?.id === post.id) resetEditor();
        await load();
      } catch (error) {
        if (current === generation) message(error.message);
      } finally {
        button.disabled = false;
      }
    }));
    if (social && permissions.includes("social_guardar")) controls.append(action(post.guardado ? "Quitar de guardadas" : "Guardar publicación", async event => {
      const control = event.currentTarget, current = generation;
      control.disabled = true;
      try {
        await api("social_guardado", { id:post.id, modo:post.guardado ? "quitar" : "guardar" });
        if (current !== generation) return;
        if (mode.value === "guardados") await load();
        else {
          post.guardado = !post.guardado;
          control.textContent = post.guardado ? "Quitar de guardadas" : "Guardar publicación";
        }
      } catch (error) {
        if (current === generation) message(error.message);
      } finally {
        control.disabled = false;
      }
    }));
    if (social && !post.mio && permissions.includes("social_reportar")) {
      controls.append(action("Reportar publicación", () => socialActions.report("publicacion", post.id)));
    }
    if (controls.childElementCount) article.append(controls);
    if (comments) article.append(commentThread(api, post.id, null, social ? socialActions : {}));
    return article;
  }

  async function load(append = false) {
    if (busy) {
      if (!append) refreshPending = true;
      return;
    }
    if (append && !cursor) return;
    const current = generation;
    busy = more.disabled = refresh.disabled = true;
    message("Cargando publicaciones…");
    try {
      const data = await api("publicaciones_nexo", { cursor:append ? cursor : undefined, modo:social ? mode.value : undefined });
      if (current !== generation) return;
      permissions = data.permisos;
      cursor = data.siguiente;
      form.hidden = !editing && !permissions.includes("publicar_permanente");
      if (!append) list.replaceChildren();
      if (!append && !data.lista.length) {
        const empty = social && mode.value === "guardados" ? "Todavía no guardas publicaciones visibles."
          : "Todavía no hay publicaciones en esta lista.";
        list.append(node("p", empty, "empty"));
      }
      list.append(...data.lista.map(post => card(post, data.comentarios)));
      more.hidden = !cursor;
      message();
    } catch (error) {
      if (current === generation) message(error.message);
    } finally {
      if (current === generation) {
        busy = more.disabled = refresh.disabled = false;
        if (refreshPending) {
          refreshPending = false;
          void load();
        }
      }
    }
  }

  async function save(event) {
    event.preventDefault();
    if (send.disabled) return;
    const current = generation;
    send.disabled = true;
    const input = { texto:field.value, enlace:link.value.trim(), visibilidad:scope.value };
    try {
      if (!editing && !photoField.hidden && photo.files[0]) input.foto = await socialActions.preparePhoto(photo.files[0]);
      if (current !== generation) return;
      const key = JSON.stringify(input);
      if (!editing && requestKey?.key !== key) requestKey = { key, id:crypto.randomUUID() };
      await api(editing ? "editar_publicacion" : "publicar_permanente", {
        ...input, id:editing?.id ?? requestKey.id, version:editing?.version,
      });
      if (current !== generation) return;
      resetEditor();
      socialActions.onPublished?.();
      await load();
    } catch (error) {
      if (current === generation) message(error.message);
    } finally {
      if (current === generation) send.disabled = false;
    }
  }

  cancel.onclick = resetEditor;
  form.onsubmit = save;
  more.onclick = () => load(true);
  refresh.onclick = () => load();
  mode.onchange = () => load();
  return {
    configure(active) {
      social = active;
      filters.hidden = !active;
      photoField.hidden = Boolean(editing) || !active || document.documentElement.dataset.betaFotos !== "1";
    },
    open() {
      if (!root.hidden) return;
      root.hidden = false;
      void load();
    },
    reset() {
      generation++;
      root.hidden = true;
      mode.value = "cronologico";
      cursor = permissions = null;
      refreshPending = false;
      busy = send.disabled = more.disabled = refresh.disabled = false;
      more.hidden = true;
      list.replaceChildren();
      resetEditor();
      message();
    },
  };
}
