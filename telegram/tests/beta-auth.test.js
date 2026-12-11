import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import web from "../api/web.js";
import img from "../api/img.js";
import { isolatedBackendConfigured } from "../lib/runtime.js";

const REF = "testprojectreference";
const provider = "https://" + REF + ".supabase.co";
const hostname = "nexo-test.vercel.app";
const id = "8e0f36d7-eaf0-4b99-a92c-e2fe4a7cc45e";
const mail = "one@example.test";
const password = "long-fixture-password";
const session = "a".repeat(64);
const account = "w" + id.replaceAll("-", "");
const jsonPart = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const jwt = jsonPart({ alg: "HS256" }) + "." + jsonPart({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 }) + ".fixture";
const signed = { id, email: mail, email_confirmed_at: "2026-01-01T00:00:00Z" };
const signedResponse = { user: signed, access_token: jwt, refresh_token: "fixture", expires_in: 3600, token_type: "bearer" };
let active = false;
let logoutScopes = [];
let lastUpdate;
const originalFetch = globalThis.fetch;

before(() => {
  Object.assign(process.env, {
    VERCEL: "1", VERCEL_ENV: "preview", NEXO_ISOLATED_PREVIEW: "1",
    NEXO_SUPABASE_REF: REF, SUPABASE_URL: provider,
    NEXO_AUTH_KEY: "fixture-publishable-only", SUPABASE_KEY: "fixture-service-only",
    BOT_CLAVE: "fixture-only-without-production-credentials",
  });
  globalThis.fetch = async (input, options = {}) => {
    const target = new URL(input);
    assert.equal(target.origin, provider);
    const body = options.body ? JSON.parse(options.body) : {};
    switch (target.pathname) {
      case "/auth/v1/token": return body.password === password
        ? Response.json(signedResponse)
        : Response.json({ msg: "Invalid login", error_code: "invalid_credentials" }, { status: 400 });
      case "/auth/v1/signup":
        return Response.json({ id, email: mail, identities: [{ provider: "email" }] });
      case "/auth/v1/verify": return Response.json(signedResponse);
      case "/auth/v1/recover": return Response.json({});
      case "/auth/v1/user":
        assert.ok(new Headers(options.headers).get("Authorization")?.includes(jwt));
        lastUpdate = body.password;
        return Response.json(signed);
      case "/auth/v1/logout":
        logoutScopes.push(target.searchParams.get("scope"));
        return new Response(null, { status: 204 });
      case "/rest/v1/rpc/nexo_identidad": {
        assert.equal(new Headers(options.headers).get("apikey"), "fixture-service-only");
        switch (body.p_accion) {
          case "sesion": active = true; return Response.json({ token: session });
          case "invitacion": return Response.json(body.p_datos.codigo === "INVITA1");
          case "preparar":
            assert.equal(body.p_datos.id, id);
            return Response.json(true);
          case "correo": return Response.json(mail);
          case "revocar": active = false; return Response.json(true);
        }
        break;
      }
      case "/rest/v1/rpc/web":
        if (body.p_accion === "sesion") return Response.json(active && body.p_datos.token === session ? account : null);
        if (body.p_accion === "salir") { active = false; return Response.json(true); }
        if (body.p_accion === "todas") {
          assert.equal(body.p_datos.usuario, account);
          return Response.json({ apuestas: [] });
        }
        break;
      case "/rest/v1/rpc/comunidad":
        return Response.json("data:image/png;base64,AA==");
    }
    throw new Error("Stub sin respuesta: " + target.pathname);
  };
});

after(() => { globalThis.fetch = originalFetch; });

async function call(op, fields = {}, { origin = "https://" + hostname, cookie, endpoint = web, query, headers } = {}) {
  const result = { headers: {} };
  const req = { method: endpoint === img ? "GET" : "POST", query, body: { op, ...fields }, headers: {
    "content-type": "application/json", host: hostname, origin, cookie, ...headers,
  } };
  const res = {
    setHeader(key, value) { result.headers[key.toLowerCase()] = value; },
    status(status) { result.status = status; return this; },
    json(data) { result.body = data; },
    end() {}, send(data) { result.body = data; },
  };
  await endpoint(req, res);
  return result;
}

test("guardia de aislamiento: bandera sola y producción quedan bloqueadas", async () => {
  assert.equal(isolatedBackendConfigured(), true);
  const configured = process.env.SUPABASE_URL;
  try {
    process.env.SUPABASE_URL = "https://hvjqftjyzpvnkdsbjmwt.supabase.co";
    assert.equal((await call("login")).status, 503);
    process.env.NEXO_SUPABASE_REF = "hvjqftjyzpvnkdsbjmwt";
    assert.equal((await call("login")).status, 503);
  } finally {
    process.env.SUPABASE_URL = configured;
    process.env.NEXO_SUPABASE_REF = REF;
  }
});

test("login de correo, cookie HttpOnly, CSRF, imágenes y logout", async () => {
  const fields = { usuario: mail, pass: password };
  assert.equal((await call("login", fields, { origin: "https://another.example.test" })).status, 403);
  assert.equal((await call("login", { ...fields, pass: "wrong-password" })).status, 401);
  const login = await call("login", fields);
  assert.equal(login.status, 200);
  assert.deepEqual(login.body, { token: "nexo-cookie" });
  assert.match(login.headers["set-cookie"], /^__Host-nexo=[a-f0-9]{64}; Path=\/; HttpOnly; Secure; SameSite=Strict/);
  const cookie = login.headers["set-cookie"].split(";")[0];
  assert.equal((await call("todas", { token: session })).status, 401);
  assert.equal((await call("todas", { usuario: "another" }, { cookie })).status, 200);
  assert.equal((await call("salir", {}, { cookie, origin: "https://another.example.test" })).status, 403);
  assert.equal((await call("", {}, { endpoint: img, query: { id: "1" }, headers: { authorization: "Bearer " + session } })).status, 401);
  assert.equal((await call("", {}, { endpoint: img, query: { id: "1" }, cookie })).status, 200);
  const logout = await call("salir", {}, { cookie });
  assert.match(logout.headers["set-cookie"], /Max-Age=0/);
  assert.equal((await call("todas", {}, { cookie })).status, 401);
});

test("registro por invitación, verificación, recuperación y cambio", async () => {
  const datos = { codigo: "INVITA1", nombre: "Demo", usuario: mail, pass: password, v: "2026-11-10" };
  assert.equal((await call("registro", { datos: { ...datos, codigo: "INVALIDA" } })).status, 400);
  const signup = await call("registro", { datos });
  assert.equal(signup.status, 202);
  assert.ok(signup.body.aviso && !signup.body.token);
  assert.equal((await call("nexo_confirmar", { datos: { codigo: "short" } })).status, 400);
  assert.equal((await call("nexo_confirmar", { datos: { codigo: "a".repeat(64) } })).status, 200);
  assert.deepEqual((await call("nexo_recuperar", { datos: { email: mail } })).body,
    (await call("nexo_recuperar", { datos: { email: "unknown@example.test" } })).body);
  const signedIn = await call("login", { usuario: mail, pass: password });
  const cookie = signedIn.headers["set-cookie"].split(";")[0];
  const reset = await call("nexo_restablecer", { datos: { codigo: "b".repeat(64), nueva: "new-fixture-password" } });
  assert.equal(reset.status, 200);
  assert.equal(lastUpdate, "new-fixture-password");
  assert.ok(logoutScopes.includes("global"));
  assert.equal((await call("todas", {}, { cookie })).status, 401);
  await call("login", { usuario: mail, pass: password });
  const change = await call("nexo_cambiar_clave", { datos: { actual: password, nueva: "another-fixture-password" } }, { cookie });
  assert.equal(change.status, 200);
  assert.equal(lastUpdate, "another-fixture-password");
});
