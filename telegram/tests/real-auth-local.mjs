import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { AuthClient } from "@supabase/auth-js";
import { consumeAuthLink } from "../app/beta-access.js";

function localOrigin(raw) {
  const url=new URL(raw);
  assert.equal(url.protocol,"http:");
  assert.ok(["127.0.0.1","localhost","[::1]"].includes(url.hostname),"Solo se admite una instancia local.");
  assert.equal(url.href,url.origin+"/");
  return url.origin;
}

const api=localOrigin(process.env.NEXO_LOCAL_AUTH_URL || "http://127.0.0.1:54321");
const site=localOrigin(process.env.NEXO_LOCAL_SITE_URL || "http://127.0.0.1:3000");
const mailpit=localOrigin(process.env.NEXO_LOCAL_MAILPIT_URL || "http://127.0.0.1:54324");
const publicKey=process.env.NEXO_LOCAL_AUTH_KEY;
const serviceKey=process.env.NEXO_LOCAL_SERVICE_KEY;
assert.ok(publicKey && serviceKey,"Usa las dos claves del stack local.");
const client=key=>new AuthClient({
  url:api+"/auth/v1",headers:{apikey:key,...(key.startsWith("ey") ? {Authorization:"Bearer "+key} : {})},
  autoRefreshToken:false,persistSession:false,detectSessionInUrl:false,
});
const auth=client(publicKey), admin=client(serviceKey).admin;
const email=randomUUID()+"@example.test";
const password=()=>randomUUID()+"-Q9";
const first=password(), next=password();
const seen=new Set();

async function linkFor(flow) {
  for (let attempts=0;attempts<30;attempts++) {
    const response=await fetch(mailpit+"/api/v1/messages",{signal:AbortSignal.timeout(3000)});
    assert.ok(response.ok,"Mailpit no respondió.");
    const inbox=await response.json();
    const row=inbox.messages.find(item=>!seen.has(item.ID) && item.To.some(to=>to.Address===email));
    if (row) {
      seen.add(row.ID);
      const message=await fetch(mailpit+"/api/v1/message/"+encodeURIComponent(row.ID),{signal:AbortSignal.timeout(3000)});
      const html=(await message.json()).HTML;
      const match=/href="([^"]+)"/.exec(html);
      assert.ok(match,"El correo no contiene un enlace.");
      const url=new URL(match[1].replaceAll("&amp;","&"));
      assert.equal(url.origin,site,"El correo debe volver al frontend local.");
      const parsed=consumeAuthLink(url,{replaceState(){}});
      assert.equal(parsed.flow,flow);
      assert.ok(parsed.emailCode);
      return parsed.emailCode;
    }
    await setTimeout(500);
  }
  throw new Error("Mailpit no recibió el correo esperado.");
}

const signup=await auth.signUp({email,password:first});
assert.ok(signup.error,"El alta pública debe seguir cerrada.");
const invited=await admin.inviteUserByEmail(email,{redirectTo:site+"/"});
assert.equal(Boolean(invited.error),false,"Auth no aceptó la invitación administrativa.");
const inviteCode=await linkFor("activar-invitado");
const verified=await auth.verifyOtp({type:"invite",token_hash:inviteCode});
assert.equal(verified.data.user?.id,invited.data.user.id);
assert.ok(verified.data.user?.email_confirmed_at);
assert.equal(Boolean((await auth.updateUser({password:first})).error),false);
await auth.signOut();
assert.ok((await auth.verifyOtp({type:"invite",token_hash:inviteCode})).error,"Un enlace consumido debe rechazarse.");

await setTimeout(1100);
assert.equal(Boolean((await auth.resetPasswordForEmail(email,{redirectTo:site+"/"})).error),false);
const recoveryCode=await linkFor("restablecer");
const recovered=await auth.verifyOtp({type:"recovery",token_hash:recoveryCode});
assert.equal(recovered.data.user?.id,invited.data.user.id);
assert.equal(Boolean((await auth.updateUser({password:next})).error),false);
await auth.signOut({scope:"global"});
assert.ok((await auth.signInWithPassword({email,password:first})).error);
assert.equal((await auth.signInWithPassword({email,password:next})).data.user?.id,invited.data.user.id);
await auth.signOut();
console.log("Auth local y Mailpit verificaron invitación, confirmación, uso único y recuperación.");
