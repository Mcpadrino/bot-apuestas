import { AuthClient } from "@supabase/auth-js";
import { migrationIdentity, migrationRpc } from "./migration-v1.js";
import { nexoPushEnabled } from "./push-nexo.js";
import { eventProducersEnabled, recordPasswordChange } from "./push-eventos.js";
import { guestAccountDataEnabled, guestEnrollmentEnabled, guestIdentity, guestMayEnroll, guestTrialEnabled, guestsEnabled, requestInvitation } from "./invitados.js";
import { socialId } from "./social.js";
import { betaMode, config, migrationMode } from "./runtime.js";

const COOKIE = "__Host-nexo";
const MAX_AGE = 7 * 24 * 60 * 60;
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OPERATIONS = new Set(["login", "registro", "nexo_confirmar", "nexo_recuperar", "nexo_restablecer", "nexo_cambiar_clave", "nexo_activar_invitado", "nexo_cuenta_datos"]);

export function webSession(req, legacyToken) {
  if (!betaMode()) return legacyToken;
  const parts = String(req.headers.cookie || "").split(";").map(part => part.trim());
  const cookies = parts.filter(part => part.startsWith(COOKIE + "="));
  if (cookies.length !== 1) return "";
  const token = cookies[0].slice(COOKIE.length + 1);
  return TOKEN_PATTERN.test(token) ? token : "";
}

export function writeSession(res, token = "") {
  const valid = TOKEN_PATTERN.test(token);
  res.setHeader("Set-Cookie", COOKIE + "=" + (valid ? token : "") +
    "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + (valid ? MAX_AGE : 0));
}

export function sameOriginJSON(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) return false;
  const host = req.headers.host;
  const origin = req.headers.origin;
  if (!host || !origin) return false;
  if (origin === "https://" + host) return true;
  return config("VERCEL") !== "1" && /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host)
    && origin === "http://" + host;
}

function authClient(key = config("NEXO_AUTH_KEY"), admin = false) {
  return new AuthClient({
    url: config("SUPABASE_URL") + "/auth/v1",
    headers: { apikey:key, ...(admin && !key.startsWith("sb_secret_") ? { Authorization:"Bearer " + key } : {}) },
    autoRefreshToken: false,
    persistSession: false,
    fetch: (input, options) => fetch(input, { ...options, signal: AbortSignal.timeout(8000) }),
    detectSessionInUrl: false,
  });
}

export async function identity(action, data = {}) {
  if (migrationMode()) return migrationIdentity(action, data);
  const response = await fetch(config("SUPABASE_URL") + "/rest/v1/rpc/nexo_identidad", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: { apikey: config("SUPABASE_KEY"), Authorization: "Bearer " + config("SUPABASE_KEY"), "content-type": "application/json" },
    body: JSON.stringify({ p_accion: action, p_datos: data }),
  });
  if (!response.ok) throw new Error("Operación de identidad no disponible.");
  return response.json();
}

function emailOf(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
}

function passwordOk(value) {
  return typeof value === "string" && value.length >= 12 && Buffer.byteLength(value) <= 72;
}

function validLink(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{32,256}$/.test(value);
}

export function isManagedAuthOperation(op) {
  return OPERATIONS.has(op);
}

export async function managedAuth(req, res, b, findSession) {
  const auth = authClient();
  const data = b.datos || {};
  switch (b.op) {
    case "nexo_cuenta_datos": {
      if (!guestAccountDataEnabled(req)) return res.status(403).json({error:"Esta herramienta aún no está habilitada."});
      const token=webSession(req,"");
      if (!token) return res.status(401).json({error:"Inicia sesión para consultar tus datos."});
      const {accion,parte,cursor,clave}=data;
      if (!["estado","exportar","solicitar_baja","cancelar_baja"].includes(accion)
        || (accion==="exportar" && (typeof parte!=="string" || !/^[a-z_]{1,24}$/.test(parte) || (cursor!=null && !socialId(cursor))))) {
        return res.status(400).json({error:"Revisa la operación solicitada."});
      }
      let verificado;
      if (accion==="solicitar_baja" || accion==="cancelar_baja") {
        const email=await guestIdentity("correo",{token});
        if (!email || !passwordOk(clave)) return res.status(403).json({error:"Confirma la contraseña actual."});
        const result=await auth.signInWithPassword({email,password:clave});
        if (result.error?.status===429) return res.status(429).json({error:"Intenta de nuevo más tarde."});
        if (result.error || !result.data.user?.email_confirmed_at) return res.status(403).json({error:"La contraseña es incorrecta."});
        verificado=result.data.user.id;
        await auth.signOut({scope:"local"});
      }
      const result=await migrationRpc("nexo_beta_cuenta_datos",accion,{token,parte,cursor,verificado});
      return result ? res.status(200).json(result) : res.status(403).json({error:"Solo puedes consultar los datos de tu cuenta."});
    }
    case "login": {
      const email = emailOf(b.usuario);
      if (!email || !passwordOk(b.pass)) return res.status(401).json({ error: "Correo o contraseña incorrectos." });
      const { data: signed, error } = await auth.signInWithPassword({ email, password: b.pass });
      if (error || !signed.user?.email_confirmed_at) return res.status(401).json({ error: "No se pudo entrar. Revisa tus credenciales y confirma tu correo." });
      const data={id:signed.user.id};
      let issued=await identity("sesion",data);
      if (!issued && guestsEnabled(req)) {
        issued=await guestIdentity("sesion",data)
          || (guestMayEnroll(req,signed.user.email) ? await guestIdentity("activar",data) : null);
      }
      await auth.signOut({ scope: "local" });
      if (!issued?.token) return res.status(403).json({ error: migrationMode()
        ? "Tu correo aún no está vinculado a una cuenta de Bitácora."
        : "Tu cuenta necesita una invitación vigente para entrar a esta beta." });
      writeSession(res, issued.token);
      return res.status(200).json({ token: "nexo-cookie" });
    }
    case "registro": {
      if (guestMayEnroll(req,emailOf(data.usuario))) {
        return requestInvitation(res,data,authClient(config("NEXO_V1_SERVICE_KEY"),true).admin);
      }
      if (migrationMode()) return res.status(403).json({ error: "El registro está cerrado durante la transición." });
      const email = emailOf(data.usuario);
      const code = typeof data.codigo === "string" ? data.codigo.trim().toUpperCase() : "";
      const name = typeof data.nombre === "string" ? data.nombre.trim() : "";
      if (!email || !passwordOk(data.pass) || !/^[A-Z0-9]{4,12}$/.test(code) || name.length < 2 || name.length > 40 || data.v !== "2026-11-10") {
        return res.status(400).json({ error: "Revisa el correo, la invitación, los términos y la contraseña." });
      }
      if (!await identity("invitacion", { codigo: code })) return res.status(400).json({ error: "Invitación inválida o agotada." });
      const { data: signup, error } = await auth.signUp({ email, password: data.pass });
      if (error?.status === 429) return res.status(429).json({ error: "Demasiadas solicitudes. Intenta más tarde." });
      if (signup?.user?.identities?.length && !signup.user.email_confirmed_at && !signup.session) {
        await identity("preparar", { id: signup.user.id, codigo: code, nombre: name, v: data.v });
      }
      // The same response covers pre-existing accounts and avoids confirming an email's existence.
      return res.status(202).json({ aviso: "Si el alta procede, recibirás un enlace para confirmar tu correo. Después podrás iniciar sesión." });
    }
    case "nexo_activar_invitado": {
      if (!guestEnrollmentEnabled(req) && !guestTrialEnabled(req)) return res.status(403).json({ error:"El ingreso por invitación está cerrado." });
      if (!validLink(data.codigo) || !passwordOk(data.nueva)) return res.status(400).json({ error:"Revisa el enlace y la contraseña." });
      const result=await auth.verifyOtp({type:"invite",token_hash:data.codigo});
      const user=result.data?.user;
      if (result.error || !user?.email_confirmed_at || !guestMayEnroll(req,user.email) || !await guestIdentity("comprobar_alta",{id:user.id})) {
        await auth.signOut({scope:"local"});
        return res.status(400).json({error:"La invitación caducó o fue revocada."});
      }
      const changed=await auth.updateUser({password:data.nueva});
      const issued=!changed.error && await guestIdentity("activar",{id:user.id});
      await auth.signOut({scope:"local"});
      if (!issued?.token) return res.status(409).json({error:"El alta no pudo terminar. Solicita ayuda al administrador."});
      writeSession(res,issued.token);
      return res.status(200).json({token:"nexo-cookie",aviso:"Correo confirmado. Bienvenido a Nexo."});
    }
    case "nexo_confirmar": {
      if (!validLink(data.codigo)) return res.status(400).json({ error: "El enlace es inválido o caducó." });
      const result = await auth.verifyOtp({ token_hash: data.codigo, type: "signup" });
      if (result.error || !result.data.user?.email_confirmed_at) return res.status(400).json({ error: "El enlace es inválido o caducó." });
      await auth.signOut({ scope: "local" });
      return res.status(200).json({ aviso: "Correo confirmado. Ya puedes iniciar sesión." });
    }
    case "nexo_recuperar": {
      const email = emailOf(data.email);
      if (!email) return res.status(400).json({ error: "Escribe un correo válido." });
      const { error } = await auth.resetPasswordForEmail(email);
      if (error?.status === 429) return res.status(429).json({ error: "Demasiadas solicitudes. Intenta más tarde." });
      return res.status(202).json({ aviso: "Si puedes recuperar esa cuenta, recibirás un enlace para elegir otra contraseña." });
    }
    case "nexo_restablecer":
    case "nexo_cambiar_clave": {
      if (!passwordOk(data.nueva)) return res.status(400).json({ error: "Usa al menos 12 caracteres y un máximo de 72 bytes." });
      let verified;
      if (b.op === "nexo_restablecer") {
        if (!validLink(data.codigo)) return res.status(400).json({ error: "El enlace es inválido o caducó." });
        verified = await auth.verifyOtp({ token_hash: data.codigo, type: "recovery" });
      } else {
        const token=webSession(req,"");
        const account=await findSession(token);
        const email=account ? await identity("correo",{usuario:account})
          : guestsEnabled(req) && token ? await guestIdentity("correo",{token}) : null;
        if (!email) return res.status(401).json({ error: "Inicia sesión para cambiar tu contraseña." });
        if (!email || !passwordOk(data.actual)) return res.status(400).json({ error: "Revisa la contraseña actual." });
        verified = await auth.signInWithPassword({ email, password: data.actual });
      }
      const user = verified.data?.user;
      if (verified.error || !user?.email_confirmed_at) return res.status(400).json({ error: "Verificación inválida o caducada." });
      const changed = await auth.updateUser({ password: data.nueva });
      if (changed.error) return res.status(400).json({ error: "No se pudo cambiar la contraseña. Elige una distinta o solicita otro enlace." });
      await identity("revocar", { id: user.id });
      if (guestsEnabled(req)) await guestIdentity("revocar_sesiones",{id:user.id});
      await auth.signOut({ scope: "global" });
      if (nexoPushEnabled(req) && eventProducersEnabled()) {
        await recordPasswordChange(changed.data.user).catch(() => console.warn("Web Push: aviso de cuenta no disponible."));
      }
      writeSession(res);
      return res.status(200).json({ aviso: "Contraseña actualizada. Inicia sesión de nuevo." });
    }
    default:
      return res.status(400).json({ error: "Operación desconocida." });
  }
}
