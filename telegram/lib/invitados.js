import { experienciaCuenta } from "../app/experience-contract.js";
import { BETA_BRANCH, BETA_HOST, config, migrationPreviewAuthorized } from "./runtime.js";
import { migrationRpc } from "./migration-v1.js";
import { cleanTeam, profileText, validTheme } from "./personal.js";
import { equipoPorClave, sugerencias } from "./espn.js";
import { socialId } from "./social.js";

export const guestsEnabled = req => config("NEXO_FASE8_INVITACIONES") === "1"
  && config("VERCEL_GIT_COMMIT_REF") === BETA_BRANCH && migrationPreviewAuthorized(req);
export const guestEnrollmentEnabled = req => guestsEnabled(req) && config("NEXO_FASE8_ALTAS_INVITADOS")==="1";
const testRecipient = () => config("NEXO_FASE8_BUZON_PRUEBA").toLowerCase();
export const guestTrialEnabled = req => guestsEnabled(req) && emailValid(testRecipient());
export const guestMayEnroll = (req,email) => guestEnrollmentEnabled(req)
  || (guestTrialEnabled(req) && typeof email==="string" && email.toLowerCase()===testRecipient());
export const guestSocialEnabled = req => guestsEnabled(req) && config("NEXO_FASE8_SOCIAL_INVITADOS")==="1";
export const guestIdentity = (action,data) => migrationRpc("nexo_fase8_invitados",action,data);

const emailValid = value => typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const welcomeFields = ["nombre","privado"];
const personalCapabilities = ["perfil_texto","tema","fav"];

async function publicSignupClosed() {
  try {
    const response=await fetch(config("SUPABASE_URL")+"/auth/v1/settings",{
      headers:{apikey:config("NEXO_AUTH_KEY")},cache:"no-store",signal:AbortSignal.timeout(5000),
    });
    return response.ok && (await response.json()).disable_signup===true;
  } catch {return false;}
}

export async function requestInvitation(res, data, admin, recover) {
  const email = typeof data.usuario === "string" ? data.usuario.trim().toLowerCase() : "";
  const code = typeof data.codigo === "string" ? data.codigo.trim().toUpperCase() : "";
  if (!emailValid(email) || !/^[A-F0-9]{32}$/.test(code) || data.v !== "2026-11-10") {
    return res.status(400).json({ error:"Revisa el correo, el código de invitación y los términos." });
  }
  if (!await publicSignupClosed()) return res.status(503).json({ error:"Las invitaciones están en pausa. Contacta al administrador." });
  const response = { aviso:"Si la invitación es válida, recibirás un enlace para verificar el correo y elegir tu contraseña." };
  const intento = await guestIdentity("reservar", { email, codigo:code });
  if (!intento) return res.status(202).json(response);
  const result = await admin.inviteUserByEmail(email,{ redirectTo:"https://" + BETA_HOST + "/" });
  if (result.error?.status === 429) return res.status(429).json({ error:"Intenta de nuevo más tarde." });
  if (result.error && ["email_exists","user_already_exists"].includes(result.error.code)) {
    const resumable=await migrationRpc("nexo_reanudar_invitacion","reanudar",{email,intento});
    if (resumable) {
      const {error}=await recover(email);
      if (error?.status===429) return res.status(429).json({error:"Intenta de nuevo más tarde."});
      if (error) return res.status(503).json({error:"No se pudo enviar el enlace. Solicita ayuda al administrador."});
    }
    return res.status(202).json(response);
  }
  if (result.error || !result.data.user?.id || !await guestIdentity("preparar", { intento,id:result.data.user.id })) {
    return res.status(503).json({ error:"No se pudo preparar la invitación. Pide al administrador que revise el envío de correo." });
  }
  return res.status(202).json(response);
}

export async function guestAdmin(res, token, data) {
  if (!["administracion","crear","revocar","suspender","reactivar","cerrar_sesiones"].includes(data?.accion)) {
    return res.status(400).json({ error:"Acción administrativa inválida." });
  }
  const { accion, id, dias } = data;
  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  if ((accion === "crear" && (!emailValid(email) || !Number.isInteger(dias) || dias<1 || dias>7))
    || (["revocar","suspender","reactivar","cerrar_sesiones"].includes(accion) && !socialId(id))) {
    return res.status(400).json({ error:"Revisa el correo, el estado y la vigencia." });
  }
  const result = await guestIdentity(accion,{ token,id,email,dias });
  if (!result) return res.status(403).json({ error:"La operación no está disponible para esta cuenta." });
  if (result.limite) return res.status(429).json({ error:"Alcanzaste el límite diario de invitaciones." });
  return res.status(200).json(result);
}

export async function guestOperation(res, op, data, token, profile) {
  if (op === "todas") return res.status(200).json({invitado:true,nombre:profile.nombre,
    ...(profile.bitacora ? {bitacora:true} : {}),...(profile.social ? {social:true} : {})});
  if (op === "perfil") return res.status(200).json({ ...profile,
    ...(profile.social ? {publicaciones_permanentes:true} : {}),
    capacidades_personales:[...personalCapabilities,...(profile.social ? ["avatar","portada"] : [])],
    experiencia_sincronizable:true });
  if (op === "terminos") return res.status(200).json({v:"2026-11-10"});
  if (op === "yo") return res.status(200).json({dueno:false,solo_web:true});
  if (op === "sugerir") {
    const query = typeof data?.texto === "string" ? data.texto.trim() : "";
    if (query.length<2 || query.length>100) return res.status(400).json({error:"Escribe el nombre de un equipo."});
    return res.status(200).json(await sugerencias(query));
  }
  let value;
  if (op === "perfil_texto") value=profileText(data?.perfil);
  else if (op === "tema") value=validTheme(data?.tema) ? data.tema : undefined;
  else if (op === "experiencia") value=experienciaCuenta(data?.experiencia);
  else if (op === "fav") {
    if (data?.k === "") return res.status(200).json(await guestIdentity(op,{token,valor:null}));
    if (typeof data?.k !== "string" || !/^[0-9]{1,3}\.[0-9]{1,16}$/.test(data.k)
      || !["poco","mucho"].includes(data.intensidad)) return res.status(400).json({error:"Elige un equipo válido."});
    const team=await equipoPorClave(data.k);
    if (!team) return res.status(404).json({error:"Equipo no encontrado."});
    value=cleanTeam(team,data.intensidad);
  } else if (op === "bienvenida") {
    const name=typeof data?.nombre === "string" ? data.nombre.trim() : "";
    if (Object.keys(data||{}).every(key=>welcomeFields.includes(key)) && name.length>=2
      && Array.from(name).length<=50 && typeof data.privado === "boolean") value={ nombre:name,privado:data.privado };
  } else return res.status(403).json({error:"Esta herramienta aún no está habilitada para invitados."});
  if (!value) return res.status(400).json({error:"Revisa los datos antes de guardar."});
  const result=await guestIdentity(op,{token,valor:value});
  return result ? res.status(200).json(result) : res.status(403).json({error:"La cuenta no está habilitada."});
}
