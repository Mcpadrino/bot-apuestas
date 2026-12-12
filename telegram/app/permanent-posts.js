import { commentThread } from "./post-comments.js";

export function mountPermanentPosts(root, api) {
  const find = part => root.querySelector("#nx-posts-" + part);
  const form = find("form"), field = find("texto"), link = find("enlace"), scope = find("visibilidad");
  const list = find("lista"), more = find("cargar"), refresh = find("recargar");
  const send = find("enviar"), cancel = find("cancelar"), status = find("estado");
  let cursor, editing, requestKey, permissions, busy, refreshPending, generation = 0;
  const date = new Intl.DateTimeFormat("es-MX", { dateStyle:"medium", timeStyle:"short" });

  function message(text = "") {
    status.textContent = text;
    status.hidden = !text;
  }

  function resetEditor() {
    editing = requestKey = null;
    form.reset();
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
    author.append(node("b", post.mio ? "Tú" : post.autor), time);
    if (post.visibilidad === "privada") author.append(node("small", "Solo tú"));
    head.append(author);
    article.append(head);
    if (post.texto) article.append(node("p", post.texto));
    if (post.enlace && /^https:\/\//.test(post.enlace)) {
      const url = node("a", "Abrir enlace", "ir");
      url.href = post.enlace;
      url.target = "_blank";
      url.rel = "noopener noreferrer";
      article.append(url);
    }
    const controls = node("div", "", "reacciones");
    if (post.mio && permissions.includes("editar_publicacion")) controls.append(action("Editar", () => {
      editing = post;
      form.hidden = false;
      field.value = post.texto;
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
    if (controls.childElementCount) article.append(controls);
    if (comments) article.append(commentThread(api, post.id));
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
      const data = await api("publicaciones_nexo", append ? { cursor } : {});
      if (current !== generation) return;
      permissions = data.permisos;
      cursor = data.siguiente;
      form.hidden = !editing && !permissions.includes("publicar_permanente");
      if (!append) list.replaceChildren();
      if (!append && !data.lista.length) list.append(node("p", "Todavía no hay publicaciones permanentes.", "empty"));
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
    const key = JSON.stringify(input);
    if (!editing && requestKey?.key !== key) requestKey = { key, id:crypto.randomUUID() };
    try {
      await api(editing ? "editar_publicacion" : "publicar_permanente", {
        ...input, id:editing?.id ?? requestKey.id, version:editing?.version,
      });
      if (current !== generation) return;
      resetEditor();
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
  return {
    open() {
      if (!root.hidden) return;
      root.hidden = false;
      void load();
    },
    reset() {
      generation++;
      root.hidden = true;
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
