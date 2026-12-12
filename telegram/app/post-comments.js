export function commentThread(api, publicacion, padre = null, social = {}) {
  const thread = document.createElement("details");
  const caption = document.createElement("summary");
  caption.textContent = padre ? "Respuestas" : "Comentarios";
  const list = document.createElement("div");
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.hidden = true;
  const more = document.createElement("button");
  more.type = "button";
  more.textContent = padre ? "Cargar más respuestas" : "Cargar más comentarios";
  more.hidden = true;
  const form = document.createElement("form");
  form.className = "composer";
  form.hidden = true;
  const input = document.createElement("textarea");
  input.setAttribute("aria-label", padre ? "Escribe tu respuesta" : "Escribe un comentario");
  input.placeholder = padre ? "Escribe tu respuesta" : "Escribe un comentario";
  input.maxLength = 500;
  input.rows = 2;
  input.required = true;
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "primary";
  submit.textContent = padre ? "Responder" : "Comentar";
  form.append(input, submit);
  thread.append(caption, list, status, more, form);
  let cursor, draft, loaded = false, pending = false, refresh = false;
  const target = { publicacion, padre };

  function message(text = "") {
    status.textContent = text;
    status.hidden = !text;
  }

  function show(comment, { archivar, reportar }) {
    const card = document.createElement("article");
    card.className = "msg";
    const linkAuthor = !comment.mio && comment.autor_id && social.openProfile;
    const author = document.createElement(linkAuthor ? "button" : "b");
    author.textContent = comment.mio ? "Tú" : comment.autor;
    if (linkAuthor) {
      author.type = "button";
      author.onclick = () => social.openProfile(comment.autor_id);
    }
    const text = document.createElement("p");
    text.textContent = comment.texto;
    card.append(author, text);
    if (!padre) card.append(commentThread(api, publicacion, comment.id, social));
    if (!comment.mio && reportar && social.report) {
      const report = document.createElement("button");
      report.type = "button";
      report.textContent = "Reportar comentario";
      report.onclick = () => social.report("comentario", comment.id);
      card.append(report);
    }
    if (comment.mio && archivar) {
      const archive = document.createElement("button");
      archive.type = "button";
      archive.textContent = "Archivar comentario";
      archive.onclick = async () => {
        archive.disabled = true;
        try {
          await api("archivar_comentario", { ...target, id:comment.id });
          await load();
        } catch (error) {
          message(error.message);
        } finally {
          archive.disabled = false;
        }
      };
      card.append(archive);
    }
    return card;
  }

  async function load(append = false) {
    if (pending) {
      if (!append) refresh = true;
      return;
    }
    pending = more.disabled = true;
    message("Cargando…");
    try {
      const result = await api("comentarios_nexo", { ...target, cursor:append ? cursor : undefined });
      if (!append) list.replaceChildren();
      list.append(...result.lista.map(comment => show(comment, result)));
      if (!append && result.lista.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty";
        empty.textContent = padre ? "Aún no hay respuestas." : "Aún no hay comentarios.";
        list.append(empty);
      }
      cursor = result.siguiente;
      more.hidden = !cursor;
      form.hidden = !result.comentar;
      loaded = true;
      message();
    } catch (error) {
      message(error.message);
    } finally {
      pending = more.disabled = false;
      if (refresh) {
        refresh = false;
        void load();
      }
    }
  }

  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled || !input.value.trim()) return;
    const texto = input.value.trim();
    if (draft?.texto !== texto) draft = { id:crypto.randomUUID(), texto };
    submit.disabled = true;
    try {
      await api("comentar", { ...target, ...draft });
      input.value = "";
      draft = null;
      await load();
    } catch (error) {
      message(error.message);
    } finally {
      submit.disabled = false;
    }
  };
  more.onclick = () => load(true);
  thread.ontoggle = () => { if (thread.open && !loaded) void load(); };
  return thread;
}
