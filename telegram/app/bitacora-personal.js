const categories = { apuesta:"Apuesta registrada", deposito:"Depósito", retiro:"Retiro" };
const outcomes = { pendiente:"Pendiente", ganada:"Ganada", perdida:"Perdida", nula:"Nula" };
const money = new Intl.NumberFormat("es-MX", { style:"currency", currency:"MXN" });
const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export function bitacoraCsv(rows) {
  const header = ["Fecha","Tipo","Concepto","Monto MXN","Momio decimal","Resultado","Archivado"];
  const values = rows.map(row => [
    row.fecha, categories[row.tipo], String(row.concepto).replace(/^[\s]*[=+@-]/, match => "'" + match),
    row.monto, row.cuota, outcomes[row.resultado], row.archivado ? "Sí" : "No",
  ]);
  return [header, ...values].map(row => row.map(value => '"' + String(value ?? "").replaceAll('"','""') + '"').join(",")).join("\r\n");
}

export function mountBitacora(root, api) {
  const find = name => root.querySelector("#bp-" + name);
  const form = find("form"), list = find("lista"), toggle = find("archivo"), status = find("estado");
  const type = find("tipo"), odds = find("cuota"), submit = find("guardar"), add = find("nuevo");
  const call = (accion, data) => api("bitacora_personal", { accion, ...data });
  let cursor, editing, id, generation = 0, busy = false;
  let permissions = new Set();

  function start(record) {
    if (busy) return;
    form.reset();
    editing = record;
    id = record?.id ?? crypto.randomUUID();
    type.disabled = Boolean(record);
    if (record) type.value = record.tipo;
    find("fecha").value = record?.fecha ?? today();
    find("concepto").value = record?.concepto ?? "";
    find("monto").value = record?.monto ?? "";
    odds.value = record?.cuota ?? "";
    updateForm();
    form.hidden = false;
    find("concepto").focus();
  }

  function updateForm() {
    const bet = type.value === "apuesta";
    odds.closest("label").hidden = !bet;
    odds.disabled = !bet;
    odds.required = bet;
  }

  function button(label, click) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    el.onclick = click;
    return el;
  }

  function card(row) {
    const box = document.createElement("article");
    box.className = "tarjeta";
    const title = document.createElement("b");
    title.textContent = row.concepto;
    const caption = document.createElement("p");
    caption.className = "hint";
    caption.textContent = [row.fecha, categories[row.tipo], money.format(row.monto), outcomes[row.resultado]].filter(Boolean).join(" · ");
    box.append(title, caption);
    const controls = document.createElement("div");
    controls.className = "reacciones";
    const key = { id:row.id, version:row.version };
    if (!row.archivado && permissions.has("editar")) controls.append(button("Editar", () => start(row)));
    if (!row.archivado && row.tipo === "apuesta" && permissions.has("resultados")) {
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Resultado de " + row.concepto);
      for (const [value,label] of Object.entries(outcomes)) select.add(new Option(label,value));
      select.value = row.resultado;
      controls.append(select, button("Guardar resultado", () => run(async active => {
        await call("resultado", { ...key, resultado:select.value });
        if (active !== generation) return;
        await load();
        if (active === generation) status.textContent = "Resultado guardado.";
      })));
    }
    if (permissions.has("archivar")) controls.append(button(row.archivado ? "Restaurar" : "Archivar", () => run(async active => {
      await call("archivar", { ...key, archivado:!row.archivado });
      if (active !== generation) return;
      form.hidden = true;
      await load();
      if (active === generation) status.textContent = row.archivado ? "Registro restaurado." : "Registro archivado.";
    })));
    if (controls.childElementCount) box.append(controls);
    return box;
  }

  async function load(append = false) {
    const active = generation;
    const data = await call("listar", { archivado:toggle.value === "archivados", cursor:append ? cursor : null });
    if (active !== generation) return;
    permissions = new Set(data.permisos);
    find("resumen").textContent = `Resultado de apuestas: ${money.format(data.resumen.neto)} · Ganadas: ${data.resumen.ganadas} · Perdidas: ${data.resumen.perdidas} · Nulas: ${data.resumen.nulas} · Pendientes: ${data.resumen.pendientes} · Movimientos netos: ${money.format(data.resumen.movimientos)}`;
    const entries = data.registros.map(card);
    if (append) list.append(...entries);
    else list.replaceChildren(...entries);
    if (!list.childElementCount) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "Aún no hay registros en esta lista.";
      list.append(empty);
    }
    cursor = data.cursor;
    find("mas").hidden = !cursor;
    find("herramientas").hidden = false;
    type.options[0].hidden = !permissions.has("crear");
    type.options[1].hidden = type.options[2].hidden = !permissions.has("movimientos");
    add.hidden = !permissions.has("crear") && !permissions.has("movimientos");
  }

  async function run(work) {
    if (busy) return;
    const active = generation;
    busy = true;
    toggle.disabled = true;
    root.setAttribute("aria-busy", "true");
    status.textContent = "Cargando…";
    try {
      await work(active);
      if (active === generation && status.textContent === "Cargando…") status.textContent = "";
    } catch (error) {
      if (active === generation) {
        if (error.status === 403 && !permissions.size) root.hidden = true;
        status.textContent = error.message;
      }
    } finally {
      if (active === generation) {
        busy = false;
        toggle.disabled = false;
        root.removeAttribute("aria-busy");
      }
    }
  }

  add.onclick = () => {
    if (busy) return;
    start();
    type.value = permissions.has("crear") ? "apuesta" : "deposito";
    updateForm();
  };
  find("cancelar").onclick = () => { form.hidden = true; };
  find("mas").onclick = () => run(() => load(true));
  find("recargar").onclick = () => run(() => load());
  toggle.onchange = () => run(() => load());
  type.onchange = updateForm;
  form.onsubmit = event => {
    event.preventDefault();
    void run(async active => {
      submit.disabled = true;
      try {
        await call(editing ? "editar" : type.value === "apuesta" ? "crear" : "movimiento", {
          id, version:editing?.version, tipo:type.value, fecha:find("fecha").value, concepto:find("concepto").value,
          monto:Number(find("monto").value), cuota:odds.disabled ? undefined : Number(odds.value),
        });
        if (active !== generation) return;
        form.hidden = true;
        await load();
        if (active === generation) status.textContent = "Registro guardado.";
      } finally { if (active === generation) submit.disabled = false; }
    });
  };
  find("exportar").onclick = () => run(async () => {
    const active = generation;
    const records = [];
    for (const archivado of [false,true]) {
      let next = null;
      do {
        const page = await call("listar", { archivado, cursor:next });
        if (active !== generation) return;
        records.push(...page.registros);
        next = page.cursor;
      } while (next);
    }
    const url = URL.createObjectURL(new Blob(["\uFEFF", bitacoraCsv(records)], { type:"text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "nexo-bitacora-personal.csv";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = "Exportación preparada.";
  });

  return {
    enter() {
      if (document.documentElement.dataset.bitacoraPersonal !== "1" || !root.hidden) return;
      root.hidden = false;
      void run(() => load());
    },
    reset() {
      generation++;
      busy = false;
      toggle.disabled = submit.disabled = false;
      permissions.clear();
      editing = cursor = id = null;
      root.hidden = form.hidden = find("herramientas").hidden = true;
      root.removeAttribute("aria-busy");
      find("resumen").textContent = status.textContent = "";
      list.replaceChildren();
      form.reset();
    },
  };
}
