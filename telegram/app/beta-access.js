import { webRequest } from "./api.js";

export async function bindBetaAccess(onChanged) {
  const byId = (id) => document.getElementById(id);
  const link = new URLSearchParams(location.hash.slice(1));
  const flow = link.get("auth");
  const emailCode = link.get("codigo");
  if (flow === "confirmar" || flow === "restablecer") {
    history.replaceState(null, "", location.pathname + location.search);
  }

  let status;
  try { status = await webRequest("nexo_config"); }
  catch { return; }
  if (!status?.correo) return;
  if (status.bitacora_personal) document.documentElement.dataset.bitacoraPersonal = "1";
  if (status.interacciones) document.documentElement.dataset.interacciones = "1";
  if (status.push_nexo) document.documentElement.dataset.pushNexo = "1";

  for (const id of ["l-user", "r-user"]) {
    const input = byId(id);
    const label = input.closest("label").querySelector("span");
    label.textContent = "Correo electrónico";
    input.type = "email";
    input.autocomplete = "username";
    input.maxLength = 254;
    input.placeholder = "nombre@correo.com";
  }
  const password = byId("r-pass");
  password.minLength = 12;
  password.placeholder = "Mínimo 12 caracteres";
  byId("r-btn").textContent = "Enviar confirmación";
  if (status.solo_consulta) {
    document.documentElement.dataset.consultaV1 = "1";
    byId("reg-det").hidden = true;
    byId("nexo-beta-sin-config").textContent = "El acceso a tus registros históricos se habilitará después de verificar el respaldo.";
  }
  byId("acceso-telegram").hidden = true;
  byId("nexo-recuperar").hidden = !status.disponible;
  byId("nexo-cambiar").hidden = !status.disponible;
  byId("nexo-beta-sin-config").hidden = status.disponible;

  const dialog = byId("nexo-auth-dialog");
  const form = byId("nexo-auth-form");
  const email = byId("nexo-auth-email");
  const current = byId("nexo-auth-actual");
  const next = byId("nexo-auth-nueva");
  const message = byId("nexo-auth-estado");
  const submit = byId("nexo-auth-aplicar");
  let selected;
  const labels = {
    confirmar: ["Confirma tu correo", "Confirmar correo"],
    recuperar: ["Recupera tu cuenta", "Enviar enlace"],
    restablecer: ["Elige una contraseña nueva", "Restablecer contraseña"],
    cambiar: ["Cambia tu contraseña", "Guardar contraseña"],
  };

  function setInput(input, visible) {
    input.closest("label").hidden = !visible;
    input.disabled = !visible;
    input.required = visible;
  }
  function open(mode) {
    selected = mode;
    form.reset();
    message.textContent = "";
    const [title, action] = labels[mode];
    byId("nexo-auth-titulo").textContent = title;
    submit.textContent = action;
    submit.disabled = false;
    setInput(email, mode === "recuperar");
    setInput(current, mode === "cambiar");
    setInput(next, mode === "restablecer" || mode === "cambiar");
    dialog.showModal();
  }

  byId("nexo-recuperar").addEventListener("click", () => open("recuperar"));
  byId("nexo-cambiar").addEventListener("click", () => open("cambiar"));
  byId("nexo-auth-cerrar").addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submit.disabled = true;
    message.textContent = "Procesando…";
    try {
      const operations = {
        confirmar: "nexo_confirmar", recuperar: "nexo_recuperar",
        restablecer: "nexo_restablecer", cambiar: "nexo_cambiar_clave",
      };
      const result = await webRequest(operations[selected], { datos: {
        email: email.value, actual: current.value, nueva: next.value,
        codigo: ["confirmar", "restablecer"].includes(selected) ? emailCode : undefined,
      } });
      form.reset();
      message.textContent = result.aviso;
      if (selected === "cambiar" || selected === "restablecer") onChanged(result.aviso);
    } catch (error) {
      message.textContent = error.message;
      submit.disabled = false;
    }
  });
  if (status.disponible && emailCode && ["confirmar", "restablecer"].includes(flow)) open(flow);
}
