import assert from "node:assert/strict";
import { test } from "node:test";
import web from "../api/web.js";
import { allowAttempt } from "../lib/auth-limits.js";

test("el límite de acceso separa correos, operaciones y orígenes y se recupera",()=>{
  const ip="192.0.2.1";
  for (let i=0; i<10; i++) assert.equal(allowAttempt("login",ip,email,0),true);
  assert.equal(allowAttempt("login",ip,email,1),false);
  assert.equal(allowAttempt("login","192.0.2.2",email,1),true);
  assert.equal(allowAttempt("login",ip,"otra@example.test",1),true);
  assert.equal(allowAttempt("nexo_recuperar",ip,email,1),true);
  assert.equal(allowAttempt("login",ip,email,600000),true);
});
import { consumeAuthLink } from "../app/beta-access.js";
import { BETA_HOST, BETA_BRANCH, BITACORA_V1_REF } from "../lib/runtime.js";

const id="f414eab2-b9f5-4bd6-a102-bd4be41daca0";
const attempt="22ff9c42-c02f-4658-a72e-00b14666539f";
const email="invitada@example.test";
const secret="sb_secret_fixture_only";
const token="c".repeat(64);
const proof="a".repeat(64);
const sha="b".repeat(40);

test("retornos de Auth borran credenciales antes de navegar y conservan los enlaces de la app",()=>{
  const replacements=[];
  const history={replaceState(_state,_title,url){replacements.push(url);}};
  const returned=consumeAuthLink({hash:"#access_token=ficticio&refresh_token=ficticio&type=invite",
    search:"?code=ficcion&error_description=texto&vista=movil",pathname:"/"},history);
  assert.equal(returned.standard,true);
  assert.equal(returned.emailCode,null);
  assert.deepEqual(replacements,["/?vista=movil"]);
  const valid=consumeAuthLink({hash:"#auth=restablecer&codigo="+"a".repeat(64),search:"",pathname:"/"},history);
  assert.equal(valid.flow,"restablecer");
  assert.equal(valid.emailCode,"a".repeat(64));
  consumeAuthLink({hash:"#perfil",search:"",pathname:"/"},history);
  assert.deepEqual(replacements,["/?vista=movil","/"]);
});

test("el contrato HTTP verifica el correo invitado y revoca las sesiones al recuperar la contraseña",async()=>{
  const env={VERCEL:"1",VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:BETA_BRANCH,VERCEL_GIT_COMMIT_SHA:sha,VERCEL_BRANCH_URL:BETA_HOST,
    NEXO_V1_PREVIEW:"1",NEXO_V1_HOST:BETA_HOST,NEXO_V1_COMMIT:sha,NEXO_V1_BACKUP_SHA:proof,NEXO_FASE8_INVITACIONES:"1",
    NEXO_FASE8_ALTAS_INVITADOS:"1",NEXO_FASE8_BUZON_PRUEBA:"",
    SUPABASE_URL:"https://"+BITACORA_V1_REF+".supabase.co",SUPABASE_KEY:"legacy_fixture",NEXO_V1_SERVICE_KEY:secret,
    NEXO_AUTH_KEY:"public_fixture",BOT_CLAVE:"bot_fixture"};
  const oldEnv=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  Object.assign(process.env,env);
  const realFetch=globalThis.fetch;
  const person={id,email,email_confirmed_at:"2026-12-13T00:00:00Z"};
  const encode=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
  const jwt=encode({alg:"HS256"})+"."+encode({sub:id,exp:Math.floor(Date.now()/1000)+3600})+".fixture";
  const signed={user:person,access_token:jwt,refresh_token:"fixture",expires_in:3600,token_type:"bearer"};
  let active=false, admitted=false, appointments=0, recovered=0, failMail=false, prepared=false;
  let publicSignupOpen=false, duplicate=false, used=false, password="invited-fixture-password";
  globalThis.fetch=async(input,opts={})=>{
    const target=new URL(input);
    assert.equal(target.origin,env.SUPABASE_URL);
    const data=opts.body ? JSON.parse(opts.body) : {};
    const headers=new Headers(opts.headers);
    switch(target.pathname) {
      case "/auth/v1/settings":
        return Response.json({disable_signup:!publicSignupOpen});
      case "/auth/v1/invite":
        assert.equal(headers.get("apikey"),secret);
        assert.equal(data.email,email);
        appointments++;
        if(failMail) return Response.json({code:"unexpected_failure",message:"SMTP unconfigured"},{status:500});
        if(duplicate) return Response.json({error_code:"email_exists",message:"Exists"},{status:422});
        return Response.json({id,email,invited_at:"2026-12-12T00:00:00Z"});
      case "/auth/v1/verify":
        assert.equal(headers.get("apikey"),env.NEXO_AUTH_KEY);
        assert.ok(["invite","recovery"].includes(data.type));
        assert.match(data.token_hash,/^[a-f]{64}$/);
        if(used) return Response.json({error_code:"otp_expired",message:"Expired"},{status:403});
        return Response.json(signed);
      case "/auth/v1/token":
        assert.equal(data.password,password);
        return Response.json(signed);
      case "/auth/v1/user":
        assert.equal(headers.get("authorization"),"Bearer "+jwt);
        password=data.password;
        return Response.json(person);
      case "/auth/v1/logout":
        return new Response(null,{status:204});
      case "/auth/v1/recover":
        assert.equal(data.email,email);
        assert.equal(target.searchParams.get("redirect_to"),"https://"+BETA_HOST+"/");
        recovered++;
        return Response.json({});
      case "/rest/v1/rpc/nexo_v1_identidad":
        assert.equal(data.p_respaldo,proof);
        return Response.json(data.p_accion==="revocar" ? true : null);
      case "/rest/v1/rpc/nexo_reanudar_invitacion":
        assert.deepEqual(data.p_datos,{email,intento:attempt});
        return Response.json(true);
      case "/rest/v1/rpc/nexo_fase8_invitados": {
        assert.equal(headers.get("apikey"),secret);
        assert.equal(data.p_respaldo,proof);
        const fields=data.p_datos;
        switch(data.p_accion) {
          case "reservar":return Response.json(fields.codigo==="C".repeat(32) && fields.email===email ? attempt : null);
          case "preparar":
            prepared=true;
            assert.deepEqual(fields,{intento:attempt,id});
            return Response.json(true);
          case "comprobar_alta": return Response.json(prepared && fields.id===id);
          case "activar":
            if(admitted || !prepared || fields.id!==id) return Response.json(null);
            active=admitted=true;
            return Response.json({token});
          case "sesion":
            active=admitted && fields.id===id;
            return Response.json(active ? {token}:null);
          case "perfil":return Response.json(active && fields.token===token ? {invitado:true,nombre:"Invitada"}:null);
          case "revocar_sesiones":
            assert.equal(fields.id,id);
            active=false;
            return Response.json(true);
        }
      }
    }
    throw Error("Operación inesperada en el doble de Supabase Auth.");
  };

  async function request(op,datos={},cookie,other={}) {
    const out={headers:{}};
    await web({method:"POST",headers:{host:BETA_HOST,origin:"https://"+BETA_HOST,cookie,"content-type":"application/json"},
      body:{op,datos,...other}},
      {setHeader(k,v){out.headers[k.toLowerCase()]=v;},status(status){out.status=status;return this;},json(body){out.body=body;}});
    return out;
  }
  try {
    const data={codigo:"C".repeat(32),usuario:email,v:"2026-11-10"};
    process.env.NEXO_FASE8_ALTAS_INVITADOS="0";
    assert.equal((await request("registro",data)).status,403);
    process.env.NEXO_FASE8_BUZON_PRUEBA=email;
    assert.equal((await request("registro",{...data,usuario:"otra@example.test"})).status,403);
    publicSignupOpen=true;
    assert.equal((await request("registro",data)).status,503);
    assert.equal(appointments,0);
    publicSignupOpen=false;
    const invalid=await request("registro",{...data,codigo:"B".repeat(32)});
    assert.equal(invalid.status,202);
    assert.equal(appointments,0);
    failMail=true;
    assert.equal((await request("registro",data)).status,503);
    failMail=false;
    const enrolled=await request("registro",data);
    assert.equal(enrolled.status,202);
    assert.deepEqual(enrolled.body,invalid.body);
    assert.equal(appointments,2);
    used=true;
    assert.match((await request("nexo_activar_invitado",{codigo:"d".repeat(64),nueva:"nueva-clave-privada"})).body.error,/Recuperar contraseña/);
    used=false;
    duplicate=true;
    assert.equal((await request("registro",data)).status,202);
    assert.equal(recovered,1);
    const verified=await request("nexo_activar_invitado",{codigo:"d".repeat(64),nueva:"nueva-clave-privada"});
    assert.equal(verified.status,200);
    assert.match(verified.headers["set-cookie"],/^__Host-nexo=.+HttpOnly; Secure; SameSite=Strict/);
    const cookie=verified.headers["set-cookie"].split(";")[0];
    assert.equal((await request("perfil",{},cookie)).body.invitado,true);
    assert.equal((await request("feed",{},cookie)).status,403);
    assert.equal((await request("nexo_recuperar",{email})).status,202);
    assert.equal(recovered,2);
    const reset=await request("nexo_restablecer",{codigo:"e".repeat(64),nueva:"clave-recuperada-fixture"});
    assert.equal(reset.status,200);
    assert.match(reset.headers["set-cookie"],/Max-Age=0/);
    assert.equal((await request("perfil",{},cookie)).status,401);
    assert.equal((await request("login",{},null,{usuario:email,pass:password})).status,200);
  } finally {
    globalThis.fetch=realFetch;
    for (const [key,val] of Object.entries(oldEnv)) {
      if(val===undefined) delete process.env[key]; else process.env[key]=val;
    }
  }
});
