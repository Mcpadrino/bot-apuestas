import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = new URL("../../supabase/", import.meta.url);
const account = "a82fa698-582c-4f13-a9a2-89e4436ba868";
const second = "c6c4ff6b-972a-4bc8-9c0f-4085139ea726";
const snapshotSha = "a".repeat(64);
const db = new PGlite({ extensions: { pgcrypto } });
after(() => db.close());
const get = async (query, params = []) => (await db.query(query, params)).rows[0]?.value;
const identity = (action, data = {}, proof = snapshotSha) =>
  get("select public.nexo_v1_identidad($1,$2,$3) as value", [action, JSON.stringify(data), proof]);
const community = (action, data = {}) =>
  get("select public.nexo_v1_comunidad($1,$2,$3) as value", [action, JSON.stringify(data), snapshotSha]);
const personal = (action, token, cambio, extras = {}) =>
  get("select public.nexo_fase5_personal($1,$2,$3) as value", [action, JSON.stringify({ token, cambio, ...extras }), snapshotSha]);
const media = (action, token, cambio, extras = {}) =>
  get("select public.nexo_fase5_medios($1,$2,$3) as value", [action, JSON.stringify({ token, cambio, ...extras }), snapshotSha]);
const inbox = (action, token, data = {}) =>
  get("select public.nexo_fase5_avisos($1,$2,$3) as value", [action, JSON.stringify({ token, ...data }), snapshotSha]);
const post = (action, token, data = {}) =>
  get("select public.nexo_fase5_publicaciones($1,$2,$3) as value", [action, JSON.stringify({ token, ...data }), snapshotSha]);
const comment = (action, token, data = {}) =>
  get("select public.nexo_fase5_comentarios($1,$2,$3) as value", [action, JSON.stringify({ token, ...data }), snapshotSha]);

const preserved = () => get(`select jsonb_build_object(
  'usuarios',(select jsonb_agg(to_jsonb(x) order by chat_id) from public.usuarios x),
  'apuestas',(select jsonb_agg(to_jsonb(x) order by id) from public.apuestas x),
  'publicaciones',(select jsonb_agg(to_jsonb(x) order by id) from public.publicaciones x),
  'avisos',(select jsonb_agg(to_jsonb(x) order by id) from public.avisos_bandeja x),
  'config',(select jsonb_agg(to_jsonb(x) order by clave) from public.config x),
  'sesiones',(select jsonb_agg(to_jsonb(x) order by token_hash) from privado.sesiones x)
) as value`);

test("consulta aditiva conserva registros y permisos, vincula una identidad y revierte sin afectar V1", async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz);
  `);
  const v1 = await readFile(new URL("esquema.sql", root), "utf8");
  const initial = v1.slice(0, v1.lastIndexOf("-- ======================= secretos"))
    .replace("create extension if not exists pgcrypto;", "create schema extensions; create extension pgcrypto with schema extensions;")
    .replace(/^create extension if not exists pg_(cron|net);\r?\n/gm, "");
  await db.exec(initial);
  await db.exec(`
    insert into public.usuarios(chat_id,nombre,usuario_web,tema,perfil)
    values ('legacy-1','Cuenta de prueba','cuenta1','{"modo":"oscuro"}','{"bio":"De prueba"}'),
           ('legacy-2','Otra cuenta de prueba','cuenta2',null,'{}');
    insert into public.apuestas(usuario,seleccion,cuota,monto,cobro) values ('legacy-1','Prueba de integridad',2,25,30);
    insert into public.publicaciones(usuario,texto,expira,historia,imagen,apuesta_id)
    values ('legacy-1','Historia que debe sobrevivir', now()-interval '1 day', true, 'data:image/png;base64,AA==', null),
           ('legacy-1','Texto de prueba', now()+interval '1 day', false, 'data:image/png;base64,AA==', 1);
    insert into public.config (clave,valor) values ('calibracion', '{"temperatura":1.3}');
    insert into public.avisos_bandeja(usuario,tipo,titulo,creado)
      select 'legacy-1','resultados','Aviso ' || i,now() from generate_series(1,105) i;
    insert into public.avisos_bandeja(usuario,tipo,titulo,creado)
      values ('legacy-1','resultados','Aviso antiguo',now()-interval '40 days'),
             ('legacy-2','resultados','Otro aviso',now());
    insert into privado.secretos(nombre,valor) values ('bot','fixture');
    insert into privado.sesiones(token_hash,chat_id)
      values (encode(extensions.digest('sesion-original','sha256'),'hex'),'legacy-1');
  `);
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'demo@example.test',null),($2,'otro@example.test',now())", [account, second]);
  const before = await preserved();
  const migration = await readFile(new URL("migracion-v1/20261212002811_nexo_v1_consulta.sql", root), "utf8");
  await db.exec(migration);
  assert.deepEqual(await preserved(), before);
  await assert.rejects(identity("estado"), /no está habilitada/);
  await db.query("insert into privado.nexo_v1_control(respaldo_sha,activo) values ($1,true)", [snapshotSha]);
  assert.equal(await identity("estado"), true);
  await assert.rejects(identity("estado", {}, "b".repeat(64)), /no está habilitada/);

  const authz = await get(`select jsonb_build_object(
    'anon',has_function_privilege('anon','public.nexo_v1_identidad(text,jsonb,text)','EXECUTE'),
    'auth',has_function_privilege('authenticated','public.nexo_v1_comunidad(text,jsonb,text)','EXECUTE'),
    'service',has_function_privilege('service_role','public.nexo_v1_identidad(text,jsonb,text)','EXECUTE'),
    'provision',has_function_privilege('service_role','privado.nexo_v1_vincular(uuid,text)','EXECUTE')
  ) as value`);
  assert.deepEqual(authz, { anon:false, auth:false, service:true, provision:false });
  await assert.rejects(db.query("select privado.nexo_v1_vincular($1,'cuenta1')", [account]), /debe estar confirmada/);
  await db.query("update auth.users set email_confirmed_at=now() where id=$1", [account]);
  await db.query("select privado.nexo_v1_vincular($1,'cuenta1')", [account]);
  await assert.rejects(db.query("select privado.nexo_v1_vincular($1,'cuenta1')", [second]), /duplicate key/);
  assert.equal(await identity("sesion", { id:second }), null);

  const token = (await identity("sesion", { id:account })).token;
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(await identity("resolver", { token }), "legacy-1");
  assert.equal(await get("select public.web('fixture','sesion',$1) as value", [JSON.stringify({token})]), null);
  await identity("aceptar_terminos", {usuario:"legacy-1"});
  const feed = await community("feed",{usuario:"legacy-1"});
  assert.equal(feed.length,1);
  assert.equal(feed[0].apuesta.cobro,null);
  assert.equal(feed[0].apuesta.monto,null);
  assert.equal(await community("imagen",{usuario:"legacy-1",id:1}),null);
  assert.equal(await community("imagen",{usuario:"legacy-1",id:2}),"data:image/png;base64,AA==");
  await assert.rejects(community("feed",{usuario:"legacy-2"}), /Sin permiso/);
  assert.deepEqual(await preserved(), before);

  await db.exec(await readFile(new URL("fase5/migrations/20261212025246_nexo_fase5_personal.sql", root), "utf8"));
  const personalPrivileges = await get(`select jsonb_build_object(
    'anon',has_function_privilege('anon','public.nexo_fase5_personal(text,jsonb,text)','EXECUTE'),
    'auth',has_function_privilege('authenticated','public.nexo_fase5_personal(text,jsonb,text)','EXECUTE'),
    'service',has_function_privilege('service_role','public.nexo_fase5_personal(text,jsonb,text)','EXECUTE'),
    'direct',has_table_privilege('service_role','privado.nexo_fase5_personal','SELECT'),
    'rls',(select relrowsecurity from pg_class where oid = 'privado.nexo_fase5_personal'::regclass)
  ) as value`);
  assert.deepEqual(personalPrivileges, { anon:false, auth:false, service:true, direct:false, rls:true });
  assert.deepEqual(await personal("leer", token), { capacidades: [], personal: null });
  await assert.rejects(personal("tema", token, { modo:"claro" }), /deshabilitada/);
  await db.query("select privado.nexo_v1_vincular($1,'cuenta2')", [second]);
  const otherToken = (await identity("sesion", { id: second })).token;
  await db.query(`insert into privado.nexo_fase5_permisos(auth_id,capacidad,activo)
    values ($1,'perfil_texto',true), ($1,'tema',true), ($1,'fav',false), ($2,'tema',true)`, [account, second]);
  assert.deepEqual(await personal("perfil_texto", token, { nombre:"Nexo Prueba", bio:"Perfil privado", frase:"Equipo" },
    { usuario:"legacy-2", auth_id:second }), { ok:true });
  await assert.rejects(personal("perfil_texto", token, { nombre:"Cruzar", bio:"", frase:"", mostrar_dinero:true }), /Texto de perfil inválido/);
  await assert.rejects(personal("perfil_texto", otherToken, { nombre:"Otra cuenta", bio:"", frase:"" }), /deshabilitada/);
  await assert.rejects(personal("tema", "f".repeat(64), { modo:"claro" }), /Sesión no válida/);
  await assert.rejects(personal("tema", token, { fondo:{tipo:"galeria",foto:"https://example.test/foto.png"} }), /Preferencias inválidas/);
  await assert.rejects(personal("tema", token, { inicio:[{}] }), /Lista de preferencias inválida/);
  await personal("tema", token, { modo:"claro", acento:null });
  await personal("tema", token, { esquinas:"cuadradas", inicio:null });
  await personal("tema", otherToken, { modo:"oscuro" });
  const other = await personal("leer", otherToken);
  assert.deepEqual(other.personal, { perfil:{}, tema:{ modo:"oscuro" } });
  assert.deepEqual((await personal("leer", token)).personal.tema, { modo:"claro", acento:null, esquinas:"cuadradas", inicio:null });
  const equipo = { k:"1.25", id:"25", ruta:"soccer/mex.1", nombre:"Club de prueba", intensidad:"poco" };
  await assert.rejects(personal("fav", token, equipo), /deshabilitada/);
  await db.query("update privado.nexo_fase5_permisos set activo=true where auth_id=$1 and capacidad='fav'", [account]);
  await assert.rejects(personal("fav", token, { ...equipo, id:"99" }), /Equipo inválido/);
  assert.deepEqual(await personal("fav", token, equipo), { equipo_fav:equipo });
  assert.deepEqual(await personal("fav", token, null), { equipo_fav:null });
  assert.equal((await personal("leer", token)).personal.equipo_fav, null);
  await db.exec(await readFile(new URL("fase5/migrations/20261212060951_nexo_fase5_medios.sql", root), "utf8"));
  assert.equal(await get("select has_function_privilege('authenticated','public.nexo_fase5_medios(text,jsonb,text)','EXECUTE') as value"), false);
  assert.equal(await get("select has_table_privilege('service_role','privado.nexo_fase5_medios','SELECT') as value"), false);
  await db.query("insert into privado.nexo_fase5_permisos values ($1,'avatar',true)", [account]);
  const photo = await readFile(new URL("./visual/foto-prueba.jpg", import.meta.url));
  const encoded = photo.toString("base64");
  assert.ok(photo.length < 65536);
  await assert.rejects(media("portada", token, encoded), /deshabilitada/);
  await assert.rejects(media("avatar", token, "AA=="), /check constraint/);
  assert.deepEqual(await media("avatar", token, encoded, { auth_id:second }), { ok:true });
  assert.equal((await personal("leer", token)).medios, undefined);
  assert.deepEqual(await media("leer", otherToken), {});
  assert.equal((await media("leer", token)).avatar, "data:image/jpeg;base64," + encoded);
  await media("avatar", token, null);
  assert.deepEqual(await media("leer", token), { avatar:null });
  await db.exec(await readFile(new URL("fase5/desactivar-medios.sql", root), "utf8"));
  await assert.rejects(media("avatar", token, encoded), /deshabilitada/);
  await db.exec(await readFile(new URL("fase5/migrations/20261212061424_nexo_fase5_avisos.sql", root), "utf8"));
  assert.equal(await get("select has_function_privilege('authenticated','public.nexo_fase5_avisos(text,jsonb,text)','EXECUTE') as value"), false);
  assert.equal(await get("select has_table_privilege('service_role','privado.nexo_fase5_avisos_leidos','SELECT') as value"), false);
  const initialInbox = await inbox("bandeja", token);
  assert.equal(initialInbox.no_leidas, 105);
  assert.equal(initialInbox.lista.length, 80);
  assert.deepEqual(initialInbox.permisos, []);
  await assert.rejects(inbox("bandeja_leer_todo", token), /deshabilitada/);
  await db.query("insert into privado.nexo_fase5_permisos values ($1,'bandeja_leer',true)", [account]);
  await assert.rejects(inbox("bandeja_leer_todo", token), /deshabilitada/);
  const otherInbox = await inbox("bandeja", otherToken);
  assert.equal(otherInbox.lista.length, 1);
  await inbox("bandeja_leer", token, { id:otherInbox.lista[0].id, usuario:"legacy-2", auth_id:second });
  assert.deepEqual(await inbox("bandeja_n", otherToken), { n:1 });
  assert.deepEqual(await inbox("bandeja_n", token), { n:105 });
  for (const id of [null, "9223372036854775808"]) await assert.rejects(inbox("bandeja_leer", token, { id }), /Aviso inválido/);
  for (let i = 0; i < 2; i++) await inbox("bandeja_leer", token, { id:initialInbox.lista[0].id });
  assert.deepEqual(await inbox("bandeja_n", token), { n:104 });
  await db.query("insert into privado.nexo_fase5_permisos values ($1,'bandeja_leer_todo',true)", [account]);
  for (let i = 0; i < 2; i++) await inbox("bandeja_leer_todo", token);
  assert.deepEqual(await inbox("bandeja_n", token), { n:0 });
  assert.deepEqual(await inbox("bandeja_n", otherToken), { n:1 });
  assert.equal((await inbox("bandeja", token)).lista.filter(x => x.leido).length, 80);
  assert.equal(await get("select count(*)::int as value from privado.nexo_fase5_avisos_leidos"), 106);
  await db.exec(await readFile(new URL("fase5/desactivar-avisos.sql", root), "utf8"));
  await assert.rejects(inbox("bandeja_leer_todo", token), /deshabilitada/);
  assert.deepEqual(await inbox("bandeja_n", token), { n:0 });
  await db.exec(await readFile(new URL("fase5/migrations/20261212062033_nexo_fase5_publicaciones.sql", root), "utf8"));
  assert.equal(await get("select has_function_privilege('anon','public.nexo_fase5_publicaciones(text,jsonb,text)','EXECUTE') as value"), false);
  assert.equal(await get("select has_table_privilege('service_role','privado.nexo_fase5_publicaciones','SELECT') as value"), false);
  const draft = { id:randomUUID(), texto:"Un análisis", visibilidad:"privada" };
  await assert.rejects(post("publicar_permanente", token, draft), /deshabilitada/);
  await db.query(`insert into privado.nexo_fase5_permisos(auth_id, capacidad, activo)
    select u, a, true from unnest(array[$1::uuid,$2::uuid]) u cross join
      unnest(array['publicar_permanente','editar_publicacion','archivar_publicacion']) a`, [account, second]);
  await assert.rejects(post("publicar_permanente", token, { ...draft, enlace:"javascript:alert(1)" }), /Publicación inválida/);
  const ownerPost = { ...draft, auth_id:second, usuario:"legacy-2" };
  for (let i = 0; i < 2; i++) assert.deepEqual(await post("publicar_permanente", token, ownerPost), { id:draft.id });
  assert.deepEqual(await post("publicar_permanente", token, { ...draft, texto:"Otro texto" }), { conflicto:true });
  assert.equal((await post("publicaciones_nexo", token)).lista.length, 1);
  assert.deepEqual((await post("publicaciones_nexo", otherToken)).lista, []);
  const editData = { ...draft, version:1, visibilidad:"comunidad", enlace:"https://example.test/noticia" };
  assert.deepEqual(await post("editar_publicacion", otherToken, editData), { conflicto:true });
  assert.deepEqual(await post("editar_publicacion", token, editData), { id:draft.id });
  assert.deepEqual(await post("editar_publicacion", token, editData), { conflicto:true });
  const visibleToOther = (await post("publicaciones_nexo", otherToken)).lista[0];
  assert.equal(visibleToOther.id, draft.id);
  assert.equal(visibleToOther.mio, false);
  assert.equal(visibleToOther.auth_id, undefined);
  assert.equal(visibleToOther.apuesta, undefined);
  assert.deepEqual(await post("archivar_publicacion", otherToken, { id:draft.id, version:2 }), { conflicto:true });
  for (let i = 0; i < 4; i++) await post("publicar_permanente", token, { ...draft, id:randomUUID() });
  assert.deepEqual(await post("publicar_permanente", token, { ...draft, id:randomUUID() }), { limite:true });
  await db.query(`insert into privado.nexo_fase5_publicaciones(id,autor,texto,visibilidad,creada)
    select gen_random_uuid(),$1,'Página de prueba','comunidad','2026-01-02T01:01:01.234567Z'::timestamptz from generate_series(1,21)`, [account]);
  const page = await post("publicaciones_nexo", otherToken);
  const next = await post("publicaciones_nexo", otherToken, { cursor:page.siguiente });
  assert.equal(page.lista.length, 20);
  assert.equal(next.lista.length, 2);
  assert.equal(new Set([...page.lista, ...next.lista].map(item => item.id)).size, 22);
  assert.equal(next.siguiente, null);

  await db.exec(await readFile(new URL("fase5/migrations/20261212062636_nexo_fase5_comentarios.sql", root), "utf8"));
  assert.equal(await get("select has_function_privilege('authenticated','public.nexo_fase5_comentarios(text,jsonb,text)','EXECUTE') as value"), false);
  assert.equal(await get("select has_table_privilege('service_role','privado.nexo_fase5_comentarios','SELECT') as value"), false);
  const rootComment = { publicacion:draft.id, id:randomUUID(), texto:"Comentario" };
  await assert.rejects(comment("comentar", otherToken, rootComment), /deshabilitada/);
  await db.query(`insert into privado.nexo_fase5_permisos(auth_id, capacidad, activo)
    select u, a, true from unnest(array[$1::uuid,$2::uuid]) u cross join
      unnest(array['comentar','archivar_comentario']) a`, [account, second]);
  for (let i = 0; i < 2; i++) assert.deepEqual(await comment("comentar", otherToken, { ...rootComment, auth_id:account }), { id:rootComment.id });
  assert.equal((await comment("comentarios_nexo", token, rootComment)).lista[0].mio, false);
  assert.deepEqual(await comment("archivar_comentario", token, rootComment), { conflicto:true });
  const reply = { publicacion:draft.id, id:randomUUID(), padre:rootComment.id, texto:"Respuesta" };
  assert.deepEqual(await comment("comentar", token, reply), { id:reply.id });
  const replyPage = await comment("comentarios_nexo", otherToken, reply);
  assert.deepEqual(replyPage.lista.map(item => [item.texto,item.mio]), [["Respuesta",false]]);
  await assert.rejects(comment("comentar", token, { ...reply, id:randomUUID(), padre:reply.id }), /Hilo no disponible/);
  await assert.rejects(comment("comentarios_nexo", token, { ...reply, publicacion:next.lista[0].id }), /Hilo no disponible/);
  await post("editar_publicacion", token, { ...editData, version:2, visibilidad:"privada" });
  await assert.rejects(comment("comentarios_nexo", otherToken, reply), /Hilo no disponible/);
  assert.deepEqual(await comment("archivar_comentario", token, reply), { id:reply.id });
  assert.deepEqual((await comment("comentarios_nexo", token, reply)).lista, []);
  await db.exec(await readFile(new URL("fase5/desactivar-comentarios.sql", root), "utf8"));
  await assert.rejects(comment("comentar", token, { ...rootComment, id:randomUUID() }), /deshabilitada/);
  assert.equal(await get("select count(*)::int as value from privado.nexo_fase5_comentarios"), 2);
  assert.deepEqual(await post("archivar_publicacion", token, { id:draft.id, version:3 }), { id:draft.id });
  await assert.rejects(comment("comentarios_nexo", token, rootComment), /Hilo no disponible/);
  assert.equal((await post("publicaciones_nexo", otherToken)).lista.some(item => item.id === draft.id), false);
  assert.equal(await get("select count(*)::int as value from privado.nexo_fase5_publicaciones where archivada is not null"), 1);
  await db.exec(await readFile(new URL("fase5/desactivar-publicaciones.sql", root), "utf8"));
  await assert.rejects(post("publicar_permanente", token, draft), /deshabilitada/);
  assert.deepEqual(await personal("tema", token, { modo:"auto" }), { ok:true });
  await db.exec(await readFile(new URL("fase5/desactivar.sql", root), "utf8"));
  await assert.rejects(personal("tema", token, { modo:"auto" }), /deshabilitada/);
  await assert.rejects(media("avatar", token, encoded), /deshabilitada/);
  const personalAfterRollback = await personal("leer", token);
  assert.deepEqual(personalAfterRollback.capacidades, []);
  assert.equal(personalAfterRollback.personal.perfil.nombre, "Nexo Prueba");
  await identity("revocar", { id:second });
  await assert.rejects(personal("leer", otherToken), /Sesión no válida/);
  assert.deepEqual(await preserved(), before);

  await db.exec(await readFile(new URL("migracion-v1/desactivar.sql", root),"utf8"));
  await assert.rejects(identity("resolver",{token}), /no está habilitada/);
  assert.equal(await get("select public.web('fixture','sesion',$1) as value", [JSON.stringify({token:"sesion-original"})]), "legacy-1");
  assert.deepEqual(await preserved(), before);
});
