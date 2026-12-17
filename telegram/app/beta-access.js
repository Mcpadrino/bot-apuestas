import { webRequest } from "./api.js";

const modes=new Set(["confirmar","restablecer","activar-invitado"]);
const callbackKeys=["access_token","refresh_token","provider_token","provider_refresh_token","token_type",
  "expires_in","expires_at","code","token_hash","error","error_code","error_description"];

export function consumeAuthLink(location, history) {
  const fragment=new URLSearchParams(location.hash.slice(1));
  const query=new URLSearchParams(location.search);
  const flow=fragment.get("auth");
  const emailCode=fragment.get("codigo");
  const invitation=fragment.get("invita");
  const standard=callbackKeys.some(key=>query.has(key) || fragment.has(key));
  if (standard || modes.has(flow) || invitation!==null) {
    for (const key of [...callbackKeys,"type","auth","codigo"]) query.delete(key);
    const search=query.toString();
    history.replaceState(null,"",location.pathname+(search ? "?"+search : ""));
  }
  return {flow:!standard && modes.has(flow) ? flow : null,
    emailCode:!standard && /^[a-zA-Z0-9_-]{32,256}$/.test(emailCode || "") ? emailCode : null,
    invitation:standard ? null : invitation,standard};
}

export async function bindBetaAccess(onChanged, onInvited) {
  const byId = (id) => document.getElementById(id);
  const {flow,emailCode,invitation,standard}=consumeAuthLink(location,history);

  let status;
  const retry = byId("nexo-config-reintentar");
  // El código del enlace ya se quitó de la URL. Mantenerlo solo en esta llamada.
  while (true) {
    try { status = await webRequest("nexo_config"); break; }
    catch {
      if (!retry) return;
      retry.hidden = false;
      await new Promise(resolve => {
        function resume() {
          retry.hidden = true;
          retry.removeEventListener("click",resume);
          window.removeEventListener("online",resume);
          resolve();
        }
        retry.addEventListener("click",resume);
        window.addEventListener("online",resume);
      });
    }
  }
  if (!status?.correo) return;
  if (status.bitacora_personal) document.documentElement.dataset.bitacoraPersonal = "1";
  if (status.interacciones) document.documentElement.dataset.interacciones = "1";
  if (status.push_nexo) document.documentElement.dataset.pushNexo = "1";
  if (status.beta_admin_invitaciones) document.documentElement.dataset.betaInvitacionesAdmin = "1";
  if (status.beta_fotos) document.documentElement.dataset.betaFotos = "1";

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
  if (status.beta_invitaciones && status.disponible) {
    document.documentElement.dataset.betaInvitaciones="1";
    byId("reg-det").hidden=false;
    byId("r-cod").maxLength=32;
    for (const id of ["r-pass","r-nom","r-user"]) {
      const field=byId(id);
      field.disabled=true;
      field.required=false;
      field.closest("label").hidden=true;
    }
    const inviteEmail=byId("nx-reg-email");
    inviteEmail.disabled=false;
    inviteEmail.required=true;
    inviteEmail.closest("label").hidden=false;
    if (/^[a-f0-9]{32}$/i.test(invitation || "")) {
      byId("r-cod").value=invitation.toUpperCase();
      byId("reg-det").open=true;
    }
    byId("r-btn").textContent="Verificar invitación";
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
    "activar-invitado": ["Verifica tu correo y crea una contraseña", "Entrar a Nexo"],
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
    setInput(next, ["restablecer","cambiar","activar-invitado"].includes(mode));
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
        "activar-invitado": "nexo_activar_invitado",
      };
      const result = await webRequest(operations[selected], { datos: {
        email: email.value, actual: current.value, nueva: next.value,
        codigo: ["confirmar", "restablecer","activar-invitado"].includes(selected) ? emailCode : undefined,
      } });
      form.reset();
      message.textContent = result.aviso;
      if (selected === "cambiar" || selected === "restablecer") onChanged(result.aviso);
      if (selected === "activar-invitado" && result.token) {dialog.close();onInvited(result.token);}
    } catch (error) {
      message.textContent = error.message;
      submit.disabled = false;
    }
  });
  if (status.disponible && emailCode && ["confirmar", "restablecer"].includes(flow)) open(flow);
  if (status.disponible && status.beta_invitaciones && emailCode && flow === "activar-invitado") open(flow);
  if (status.disponible && (standard || (flow && !emailCode))) {
    open("recuperar");
    message.textContent="Este enlace ya no abre el alta directamente. Solicita una recuperación de contraseña. Si tu invitación venció, pide una nueva.";
  }
}
