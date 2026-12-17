import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = new URL("../../supabase/", import.meta.url);
const account = "a82fa698-582c-4f13-a9a2-89e4436ba868";
const second = "c6c4ff6b-972a-4bc8-9c0f-4085139ea726";
const moderator = "d092876a-235f-4176-b4ca-a6e4fe8172e8";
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
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz, invited_at timestamptz);
  `);
  const v1 = await readFile(new URL("esquema.sql", root), "utf8");
  const initial = v1.slice(0, v1.lastIndexOf("-- ======================= secretos"))
    .replace("create extension if not exists pgcrypto;", "create schema extensions; create extension pgcrypto with schema extensions;")
    .replace(/^create extension if not exists pg_(cron|net);\r?\n/gm, "");
  await db.exec(initial);
  await db.exec(`
    insert into public.usuarios(chat_id,nombre,usuario_web,tema,perfil)
    values ('legacy-1','Cuenta de prueba','cuenta1','{"modo":"oscuro"}','{"bio":"De prueba"}'),
           ('legacy-2','Otra cuenta de prueba','cuenta2',null,'{}'),
           ('legacy-3','Moderación de prueba','cuenta3',null,'{}');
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
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'demo@example.test',null),($2,'otro@example.test',now()),($3,'moderador@example.test',now())", [account, second, moderator]);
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

  await db.exec(await readFile(new URL("fase5/migrations/20261212064157_nexo_fase5_social.sql", root), "utf8"));
  const social = (action, session, data = {}) => get(
    "select public.nexo_fase5_social($1,$2,$3) as value",
    [action, JSON.stringify({ token:session, ...data }), snapshotSha]);
  assert.equal(await get("select has_function_privilege('authenticated','public.nexo_fase5_social(text,jsonb,text)','EXECUTE') as value"), false);
  assert.equal(await get("select has_function_privilege('service_role','privado.nexo_fase5_comentarios(text,jsonb,text)','EXECUTE') as value"), false);
  assert.equal(await get("select has_table_privilege('service_role','privado.social_reportes','SELECT') as value"), false);
  assert.deepEqual(await social("social_perfil_leer", token), { mio:true, perfil:null, permisos:[] });
  const privado = { consulta:"privado_uno", privado:true, descubrible:true };
  await assert.rejects(social("social_perfil_guardar", token, privado), /no autorizada/);
  await db.query(`insert into privado.nexo_fase5_permisos(auth_id, capacidad, activo)
    select u,a,true from unnest(array[$1::uuid,$2::uuid]) u cross join unnest(array[
      'social_perfil','social_seguir','social_solicitudes','social_guardar','social_bloquear','social_reportar',
      'publicar_permanente','editar_publicacion','archivar_publicacion','comentar','archivar_comentario','bandeja_leer','bandeja_leer_todo'
    ]) a on conflict (auth_id,capacidad) do update set activo=true`, [account, second]);
  await social("social_perfil_guardar", token, privado);
  assert.deepEqual(await social("social_perfil_guardar", otherToken, privado), { conflicto:true });
  await social("social_perfil_guardar", otherToken, { consulta:"otro_publico", privado:false, descubrible:true });
  const firstProfile = (await social("social_perfil_leer", token)).perfil;
  const otherProfile = (await social("social_perfil_leer", otherToken)).perfil;
  assert.deepEqual((await social("social_personas", otherToken, { modo:"buscar", consulta:"privado_" })).lista.map(x => x.id), [firstProfile.id]);
  const beforeFollow = (await social("social_perfil_leer", otherToken, { id:firstProfile.id })).perfil;
  assert.equal(beforeFollow.bio, null);
  assert.equal(beforeFollow.puede_ver, false);
  assert.equal(beforeFollow.auth_id, undefined);
  await db.exec("update privado.nexo_fase5_publicaciones set creada=now()-interval '2 minutes' where creada>now()-interval '1 minute'");
  const communityPost = { id:randomUUID(), texto:"Solo audiencia autorizada", visibilidad:"comunidad" };
  assert.deepEqual(await post("publicar_permanente", token, communityPost), { id:communityPost.id });
  assert.deepEqual((await post("publicaciones_nexo", otherToken, { modo:"perfil", perfil:firstProfile.id })).lista, []);
  await assert.rejects(social("social_guardado", otherToken, { id:communityPost.id, modo:"guardar" }), /no disponible/);
  for (let i=0;i<2;i++) await social("social_seguimiento", otherToken, { id:firstProfile.id, modo:"seguir" });
  const solicitud = (await social("social_personas", token, { modo:"solicitudes" })).lista;
  assert.deepEqual(solicitud.map(x => x.id), [otherProfile.id]);
  assert.equal((await inbox("bandeja", token)).lista.filter(x => x.titulo==="Tienes una solicitud de seguimiento").length, 1);
  assert.deepEqual(await social("social_responder", otherToken, { id:firstProfile.id, modo:"aceptar" }), { conflicto:true });
  await social("social_responder", token, { id:otherProfile.id, modo:"aceptar" });
  assert.deepEqual((await social("social_personas", token, { modo:"seguidores" })).lista.map(x => x.id), [otherProfile.id]);
  assert.deepEqual((await social("social_personas", otherToken, { modo:"seguidos" })).lista.map(x => x.id), [firstProfile.id]);
  const followed = await post("publicaciones_nexo", otherToken, { modo:"seguidos" });
  const followingPage = await post("publicaciones_nexo", otherToken, { modo:"seguidos", cursor:followed.siguiente });
  assert.equal(new Set([...followed.lista, ...followingPage.lista].map(x => x.id)).size, 22);
  assert.equal((await social("social_perfil_leer", otherToken, { id:firstProfile.id })).perfil.bio, "Perfil privado");
  await social("social_guardado", otherToken, { id:communityPost.id, modo:"guardar" });
  assert.equal((await post("publicaciones_nexo", otherToken, { modo:"guardados" })).lista[0].guardado, true);
  assert.deepEqual((await post("publicaciones_nexo", token, { modo:"guardados" })).lista, []);
  const socialComment = { publicacion:communityPost.id,id:randomUUID(),texto:"Comentario social" };
  for (let i=0;i<2;i++) await comment("comentar", otherToken, socialComment);
  const notice = (await inbox("bandeja", token)).lista.find(x => x.titulo==="Comentaron tu publicación");
  assert.match(notice.id, /^social:/);
  await inbox("bandeja_leer", otherToken, { id:notice.id });
  assert.equal((await inbox("bandeja", token)).lista.find(x => x.id===notice.id).leido, null);
  await inbox("bandeja_leer", token, { id:notice.id });
  assert.ok((await inbox("bandeja", token)).lista.find(x => x.id===notice.id).leido);
  await comment("comentar", token, { ...socialComment,id:randomUUID(),padre:socialComment.id,texto:"Respuesta" });
  assert.ok((await inbox("bandeja", otherToken)).lista.some(x => x.titulo==="Respondieron a tu comentario"));
  await inbox("bandeja_leer_todo", otherToken);
  assert.deepEqual(await inbox("bandeja_n", otherToken), { n:0 });

  await assert.rejects(social("social_moderacion", token, { modo:"pendiente" }), /no autorizada/);
  await social("social_reporte", otherToken, { id:communityPost.id, tipo:"publicacion", motivo:"spam", detalle:"Detalle de prueba" });
  await social("social_reporte", otherToken, { id:communityPost.id, tipo:"publicacion", motivo:"spam" });
  await db.query("select privado.nexo_v1_vincular($1,'cuenta3')", [moderator]);
  const modToken = (await identity("sesion", { id:moderator })).token;
  await db.query("insert into privado.nexo_fase5_permisos values ($1,'social_moderar',true),($2,'social_moderar',true)", [account, moderator]);
  assert.deepEqual((await social("social_moderacion", token, { modo:"pendiente" })).lista, []);
  const queue = (await social("social_moderacion", modToken, { modo:"pendiente" })).lista;
  assert.equal(queue.length, 1);
  assert.deepEqual(await social("social_moderar", token, { id:queue[0].id, modo:"ocultado" }), { conflicto:true });
  await social("social_moderar", modToken, { id:queue[0].id, modo:"ocultado" });
  assert.deepEqual((await post("publicaciones_nexo", otherToken, { modo:"guardados" })).lista, []);
  await assert.rejects(comment("comentarios_nexo", otherToken, socialComment), /Hilo no disponible/);
  await social("social_moderar", modToken, { id:queue[0].id, modo:"restaurado" });
  assert.ok((await post("publicaciones_nexo", otherToken, { modo:"guardados" })).lista.length);
  await social("social_bloqueo", token, { id:otherProfile.id, modo:"bloquear" });
  assert.equal(await social("social_perfil_leer", otherToken, { id:firstProfile.id }), null);
  assert.deepEqual((await social("social_personas", otherToken, { modo:"buscar", consulta:"privado" })).lista, []);
  assert.deepEqual((await post("publicaciones_nexo", otherToken, { modo:"guardados" })).lista, []);
  assert.equal((await inbox("bandeja", token)).lista.some(x => x.id===notice.id), false);
  await assert.rejects(comment("comentar", otherToken, { ...socialComment,id:randomUUID() }), /Hilo no disponible/);
  await social("social_bloqueo", token, { id:otherProfile.id, modo:"desbloquear" });
  assert.equal((await social("social_perfil_leer", otherToken, { id:firstProfile.id })).perfil.puede_ver, false);
  await social("social_seguimiento", token, { id:otherProfile.id, modo:"seguir" });
  assert.ok((await inbox("bandeja", otherToken)).lista.some(x => x.titulo==="Tienes un nuevo seguidor"));
  await db.exec(await readFile(new URL("fase8/migrations/20261212210818_nexo_fase8_interacciones.sql",root),"utf8"));
  const interaction = (action, session, extras = {}) => get(
    "select public.nexo_fase8_interacciones($1,$2,$3) as value",
    [action, JSON.stringify({ token:session, ...extras }), snapshotSha]);
  await assert.rejects(interaction("historias",token), /no autorizada/);
  assert.equal(await get("select has_function_privilege('anon','public.nexo_fase8_interacciones(text,jsonb,text)','EXECUTE') as value"),false);
  await db.query(`insert into privado.nexo_fase8_interaccion_permisos
    select actor,p,true from unnest(array[$1::uuid,$2::uuid]) actor
    cross join unnest(array['leer','publicar','archivar','reaccionar']) p`,[account,second]);
  const privateStory = { id:randomUUID(),texto:"Historia privada",visibilidad:"privada" };
  const followedStory = { id:randomUUID(),texto:"Historia para seguidores",visibilidad:"seguidores" };
  await interaction("publicar",otherToken,privateStory);
  assert.deepEqual(await interaction("publicar",otherToken,followedStory),{id:followedStory.id});
  assert.deepEqual(await interaction("publicar",otherToken,followedStory),{id:followedStory.id});
  assert.deepEqual((await interaction("historias",token)).historias.map(h=>h.id),[followedStory.id]);
  assert.equal(await interaction("archivar",token,{id:followedStory.id}),null);
  await db.query("update privado.nexo_fase8_historias set creada=now()-interval '25 hours' where id=$1",[followedStory.id]);
  assert.deepEqual((await interaction("historias",token)).historias,[]);
  assert.equal(await interaction("reaccionar",otherToken,{id:communityPost.id,activa:true}),null);
  await db.query("update privado.social_seguimientos set actualizado=now()-interval '2 minutes' where seguidor=$1 and seguido=$2",[second,account]);
  await social("social_seguimiento", otherToken, { id:firstProfile.id, modo:"seguir" });
  await social("social_responder", token, { id:otherProfile.id, modo:"aceptar" });
  await interaction("reaccionar",otherToken,{id:communityPost.id,activa:true});
  await interaction("reaccionar",otherToken,{id:communityPost.id,activa:true});
  assert.deepEqual((await interaction("reacciones",otherToken,{ids:[communityPost.id]})).reacciones[communityPost.id],{total:1,mia:true});
  await interaction("reaccionar",otherToken,{id:communityPost.id,activa:false});
  assert.equal((await interaction("reacciones",token,{ids:[communityPost.id]})).reacciones[communityPost.id].total,0);

  await db.exec(await readFile(new URL("fase8/migrations/20261212223347_nexo_fase8_push.sql",root),"utf8"));
  const push = (action, session, extras = {}) => get(
    "select public.nexo_fase8_push($1,$2,$3) as value",
    [action, JSON.stringify({ token:session, ...extras }), snapshotSha]);
  const worker = (action, extras = {}, proof = snapshotSha) => get(
    "select public.nexo_fase8_push_job($1,$2,$3) as value",[action, JSON.stringify(extras), proof]);
  const device = { id:randomUUID(),nombre:"Teléfono ficticio",endpoint:"https://fcm.googleapis.com/fcm/send/fixture",
    p256dh:"A".repeat(87),auth:"B".repeat(22) };
  const initialPush = await get("select has_function_privilege('authenticated','public.nexo_fase8_push_job(text,jsonb,text)','EXECUTE') as value");
  assert.equal(initialPush,false);
  await assert.rejects(push("estado",token),/no autorizado/);
  await assert.rejects(worker("lote",{},"z"),/no autorizada/);
  await db.query("insert into privado.nexo_fase8_push_cuentas(titular,activo) values ($1,true),($2,true)",[account,second]);
  await push("alta",token,device);
  await push("alta",token,device);
  assert.deepEqual((await push("estado",token)).dispositivos,[{id:device.id,nombre:device.nombre}]);
  assert.deepEqual((await push("estado",otherToken)).dispositivos,[]);
  assert.deepEqual(await push("alta",otherToken,{...device,id:randomUUID()}),{conflicto:true});
  assert.equal(await push("destino",otherToken,{id:notice.id.slice(7)}),null);
  assert.equal((await push("destino",token,{id:notice.id.slice(7)})).publicacion,communityPost.id);
  await push("preferencias",token,{tipos:["comentario"],zona:"America/Mexico_City",desde:1320,hasta:420});
  assert.equal(await get("select privado.nexo_push_silencio('America/Mexico_City',1320,420,'2026-12-13T06:30:00Z') as value"),true);
  assert.equal(await get("select privado.nexo_push_silencio('America/Mexico_City',1320,420,'2026-12-13T19:30:00Z') as value"),false);
  await push("preferencias",token,{tipos:["comentario"],zona:"America/Mexico_City",desde:null,hasta:null});
  assert.deepEqual(await push("prueba",token,{id:device.id}),{programada:true});
  assert.deepEqual(await push("prueba",token,{id:device.id}),{limite:true});
  assert.deepEqual(await worker("lote"),[]);
  await db.exec("update privado.nexo_fase8_push_cola set siguiente=now()-interval '1 second'");
  const [delivery] = await worker("lote");
  assert.equal(delivery.tipo,"prueba");
  assert.deepEqual(await worker("lote"),[]);
  await worker("confirma",{...delivery,estado:"enviado"});
  await comment("comentar",otherToken,{publicacion:communityPost.id,id:randomUUID(),texto:"Nuevo comentario de prueba"});
  const [event] = await worker("lote");
  assert.equal(event.tipo,"comentario");
  await worker("confirma",{...event,estado:"expirado"});
  assert.deepEqual((await push("estado",token)).dispositivos,[]);
  await db.exec(await readFile(new URL("fase8/migrations/20261213061000_nexo_fase8_push_diagnostico.sql",root),"utf8"));
  await push("alta",token,device);
  await db.query("update privado.nexo_fase8_push_cuentas set prueba_programada=null where titular=$1",[account]);
  const huella = await get("select encode(extensions.digest($1,'sha256'),'hex') as value",
    [device.endpoint+"\n"+device.p256dh+"\n"+device.auth]);
  const diagnostics = (action, session, params) => get(
    "select public.nexo_fase8_push_diagnostico($1,$2,$3) as value",[action,JSON.stringify({token:session,id:device.id,...params}),snapshotSha]);
  const past = await diagnostics("estado",token,{huella});
  assert.equal(past.coincide,true);
  assert.equal(past.prueba.estado,"procesada_sin_respuesta");
  assert.equal((await diagnostics("estado",otherToken,{huella})).prueba,null);
  assert.deepEqual(await diagnostics("programar",otherToken,{huella,demora:0}),{sin_suscripcion:true});
  assert.deepEqual(await diagnostics("programar",token,{huella:"0".repeat(64),demora:30}),{sin_suscripcion:true});
  const scheduled = await diagnostics("programar",token,{huella,demora:30});
  const pending = await diagnostics("estado",token,{huella});
  assert.equal((Date.parse(scheduled.programada)-Date.parse(pending.prueba.creada))/1000,30);
  assert.equal(pending.prueba.estado,"programada");
  const report = await readFile(new URL("consolidacion/estado-push.sql",root),"utf8");
  await db.exec("begin");
  await db.query("update privado.nexo_fase8_push_cola set creado=now()-interval '2 days' where llave=$1",["prueba:"+scheduled.id]);
  assert.ok((await db.query(report)).rows.some(r=>r.tipo==="prueba" && r.estado==="suscripcion_cambio"));
  assert.deepEqual(await worker("lote"),[]);
  await db.exec("rollback");
  assert.deepEqual(await worker("prueba",{prueba:scheduled.id}),[]);
  await db.query("update privado.nexo_fase8_push_cola set siguiente=now() where llave=$1",["prueba:"+scheduled.id]);
  const [scheduledItem] = await worker("prueba",{prueba:scheduled.id});
  assert.equal((await diagnostics("estado",token,{huella})).prueba.estado,"procesando");
  assert.deepEqual(await worker("prueba",{prueba:scheduled.id}),[]);
  await worker("confirma",{...scheduledItem,estado:"enviado",http:201});
  const accepted = (await diagnostics("estado",token,{huella})).prueba;
  assert.equal(accepted.estado,"aceptada");
  assert.equal(accepted.http,201);
  assert.ok(accepted.intento);
  await db.query("update privado.nexo_fase8_push_cuentas set prueba_programada=null where titular=$1",[account]);
  const immediate = await diagnostics("programar",token,{huella,demora:0});
  const [immediateItem] = await worker("prueba",{prueba:immediate.id});
  await worker("confirma",{...immediateItem,estado:"expirado",http:410});
  const expired = await diagnostics("estado",token,{huella});
  assert.equal(expired.suscrito,false);
  assert.equal(expired.prueba.estado,"expirada");
  assert.equal(expired.prueba.http,410);
  assert.equal(await get("select has_function_privilege('authenticated','public.nexo_fase8_push_diagnostico(text,jsonb,text)','EXECUTE') as value"),false);
  await db.exec(await readFile(new URL("fase8/migrations/20261213060000_nexo_fase8_push_eventos.sql",root),"utf8"));
  const eventPush = (action, session, extras = {}) => get(
    "select public.nexo_fase8_push_eventos_usuario($1,$2,$3) as value",[action,JSON.stringify({token:session,...extras}),snapshotSha]);
  const eventJob = (action, extras = {}, proof = snapshotSha) => get(
    "select public.nexo_fase8_push_eventos_job($1,$2,$3) as value",[action,JSON.stringify(extras),proof]);
  assert.equal(await get("select has_function_privilege('authenticated','public.nexo_fase8_push_eventos_job(text,jsonb,text)','EXECUTE') as value"),false);
  assert.equal(await get("select has_table_privilege('service_role','privado.nexo_fase8_push_eventos','SELECT') as value"),false);
  await assert.rejects(eventJob("agenda",{},"sin-respaldo"),/no autorizada/);
  await push("alta",token,device);
  await personal("fav",token,{k:"4.227",id:"227",ruta:"soccer/mex.1",intensidad:"poco"});
  const preferences = {tipos:["resultado","noticia","cuenta","comentario"],zona:"America/Mexico_City",desde:null,hasta:null};
  await eventPush("preferencias",token,preferences);
  assert.deepEqual((await eventPush("estado",token)).tipos.sort(),preferences.tipos.toSorted());
  assert.deepEqual((await eventPush("estado",otherToken)).tipos,[]);
  const baseline = {resultado:[{id:"921"}],noticia:[{id:"939",titulo:"Noticia anterior",enlace:"https://www.espn.com.mx/futbol/nota/_/id/939"}]};
  const firstAgenda = await eventJob("agenda");
  assert.equal(firstAgenda.length,2);
  assert.deepEqual(await eventJob("agenda"),[]);
  for (const source of firstAgenda) await eventJob("registrar",{...source,eventos:baseline[source.tipo]});
  assert.deepEqual(await eventJob("lote"),[]);
  await db.exec("update privado.nexo_fase8_push_fuentes set siguiente=now()");
  for (const source of await eventJob("agenda")) {
    const fresh = source.tipo==="resultado" ? {id:"922"} :
      {id:"940",titulo:"Noticia nueva",enlace:"https://www.espn.com.mx/futbol/nota/_/id/940"};
    assert.deepEqual(await eventJob("registrar",{...source,eventos:[...baseline[source.tipo],fresh]}),{ok:true});
    assert.deepEqual(await eventJob("registrar",{...source,eventos:[fresh]}),{ok:false});
  }
  const passwordChange = {id:account,cambio:"2026-12-13T00:31:15.283Z"};
  await eventJob("cuenta",passwordChange);
  await eventJob("cuenta",passwordChange);
  await db.query("update privado.nexo_fase8_push_cuentas set silencio_desde=0,silencio_hasta=1439 where titular=$1",[account]);
  await db.query("update privado.nexo_fase8_push_cuentas set zona=case when extract(hour from now() at time zone 'UTC')=23 then 'America/Mexico_City' else 'UTC' end where titular=$1",[account]);
  assert.deepEqual(await eventJob("lote"),[]);
  await eventPush("preferencias",token,preferences);
  const newDeliveries = await eventJob("lote");
  assert.deepEqual(newDeliveries.map(e=>e.tipo).sort(),["cuenta","noticia","resultado"]);
  assert.deepEqual(await eventJob("lote"),[]);
  for (const delivery of newDeliveries) {
    const destination = await eventPush("destino",token,{id:delivery.aviso});
    assert.equal(destination.tipo,delivery.tipo);
    assert.equal(await eventPush("destino",otherToken,{id:delivery.aviso}),null);
    await worker("confirma",{...delivery,estado:"enviado"});
  }
  await personal("fav",token,null);
  const result = newDeliveries.find(e=>e.tipo==="resultado");
  assert.equal(await eventPush("destino",token,{id:result.aviso}),null);
  assert.deepEqual(await eventJob("lote"),[]);
  await db.exec(await readFile(new URL("fase8/desactivar-push.sql",root),"utf8"));
  await assert.rejects(push("estado",token),/no autorizado/);

  await social("social_bloqueo", otherToken, { id:firstProfile.id, modo:"bloquear" });
  assert.deepEqual((await interaction("reacciones",otherToken,{ids:[communityPost.id]})).reacciones,{});
  await social("social_bloqueo", otherToken, { id:firstProfile.id, modo:"desbloquear" });
  await db.exec(await readFile(new URL("fase8/desactivar-interacciones.sql",root),"utf8"));
  await assert.rejects(interaction("historias",token), /no autorizada/);
  assert.equal(await get("select count(*)::int as value from privado.nexo_fase8_historias"),2);
  const socialPermissionsBefore = (await personal("leer", token)).capacidades.filter(x => !x.startsWith("social_") &&
    !["publicar_permanente","editar_publicacion","archivar_publicacion","comentar","archivar_comentario"].includes(x));
  await db.exec(await readFile(new URL("fase5/desactivar-social.sql", root), "utf8"));
  assert.deepEqual((await personal("leer", token)).capacidades, socialPermissionsBefore);
  await assert.rejects(social("social_guardado", otherToken, { id:communityPost.id, modo:"quitar" }), /no autorizada/);
  assert.equal(await get("select count(*)::int as value from privado.social_moderacion"), 2);
  await db.exec(await readFile(new URL("fase7/migrations/20261212173231_nexo_fase7_experiencia.sql", root), "utf8"));
  const visual = (action, session, experiencia, who) => get(
    "select public.nexo_fase7_experiencia($1,$2,$3) as value",
    [action, JSON.stringify({ token:session, experiencia, auth_id:who }), snapshotSha]);
  assert.equal(await get("select has_function_privilege('authenticated','public.nexo_fase7_experiencia(text,jsonb,text)','EXECUTE') as value"), false);
  assert.equal(await get("select has_table_privilege('service_role','privado.nexo_fase7_experiencia','SELECT') as value"), false);
  const selection = { v:2, experiencia:"nexo-editorial", origen:"usuario", ambiente:"sutil", material:"auto", nivel:null, fx:null };
  const beforeVisual = (await personal("leer", token)).personal;
  await assert.rejects(visual("guardar", token, { ...selection, experiencia:"editorial" }), /Experiencia inválida/);
  await assert.rejects(visual("guardar", token, { ...selection, nivel:"ligero", fx:null }), /Efectos inválidos/);
  assert.deepEqual(await visual("guardar", token, selection, second), { experiencia_visual:selection });
  assert.deepEqual(await visual("leer", token), { experiencia_visual:selection });
  assert.deepEqual(await visual("leer", otherToken), { experiencia_visual:null });
  await db.query("update privado.nexo_fase5_permisos set activo=false where auth_id=$1 and capacidad='tema'", [second]);
  await assert.rejects(visual("guardar", otherToken, selection), /no autorizada/);
  assert.deepEqual((await personal("leer", token)).personal, beforeVisual);
  assert.deepEqual(await preserved(), before);

  await db.exec(await readFile(new URL("fase8/migrations/20261212210149_nexo_fase8_bitacora.sql", root), "utf8"));
  const journal = (action, session, record = {}) => get(
    "select public.nexo_fase8_bitacora($1,$2,$3) as value",
    [action, JSON.stringify({ token:session, ...record }), snapshotSha]);
  assert.equal(await get("select has_function_privilege('authenticated','public.nexo_fase8_bitacora(text,jsonb,text)','EXECUTE') as value"), false);
  assert.equal(await get("select has_table_privilege('service_role','privado.nexo_fase8_bitacora','SELECT') as value"), false);
  const priorPermissions = await get("select count(*)::int as value from privado.nexo_fase5_permisos where activo");
  const bet = { id:randomUUID(), fecha:"2026-12-01", concepto:"Regreso de prueba", monto:50, cuota:2 };
  await assert.rejects(journal("listar",token), /no autorizada/);
  await db.query(`insert into privado.nexo_fase8_bitacora_permisos
    select $1::uuid,p,true from unnest(array['leer','crear','editar','resultados','archivar','movimientos']) p
    union all select $2::uuid,'leer',true`, [account,second]);
  const created = await journal("crear", token, { ...bet, titular:second });
  assert.equal(created.resultado,"pendiente");
  assert.equal(created.titular,undefined);
  assert.deepEqual(await journal("crear",token,bet),created);
  assert.deepEqual(await journal("crear",token,{...bet,monto:51}),{conflicto:true});
  assert.deepEqual((await journal("listar",otherToken)).registros,[]);
  await assert.rejects(journal("crear",otherToken,bet), /no autorizada/);
  await db.query("insert into privado.nexo_fase8_bitacora_permisos values ($1,'editar',true)",[second]);
  assert.equal(await journal("editar",otherToken,{...bet,version:1}),null);
  await assert.rejects(journal("editar",token,{...bet,version:1,monto:51.001}), /inválido/);
  const edited = await journal("editar",token,{...bet,version:1,monto:55});
  assert.equal(edited.version,2);
  assert.deepEqual(await journal("resultado",token,{id:bet.id,version:1,resultado:"ganada"}),{conflicto:true});
  const settled = await journal("resultado",token,{id:bet.id,version:2,resultado:"ganada"});
  assert.equal(settled.resultado,"ganada");
  await journal("movimiento",token,{...bet,id:randomUUID(),tipo:"retiro",monto:100});
  const listing = await journal("listar",token);
  assert.deepEqual(listing.resumen,{ ganadas:1, perdidas:0, nulas:0, pendientes:0, neto:55, movimientos:-100 });
  const archived = await journal("archivar",token,{id:bet.id,version:3,archivado:true});
  assert.equal(archived.archivado,true);
  assert.deepEqual(await journal("editar",token,{...bet,version:4}),{conflicto:true});
  assert.equal((await journal("listar",token,{archivado:true})).registros[0].id,bet.id);
  await journal("archivar",token,{id:bet.id,version:4,archivado:false});
  await db.query(`insert into privado.nexo_fase8_bitacora (titular,id,tipo,fecha,concepto,monto)
    select $1,gen_random_uuid(),'deposito',current_date,'Fixture de paginación',1 from generate_series(1,30)`,[account]);
  const firstPage = await journal("listar",token);
  const lastPage = await journal("listar",token,{cursor:firstPage.cursor});
  assert.equal(firstPage.registros.length,30);
  assert.equal(lastPage.registros.length,2);
  assert.equal(new Set([...firstPage.registros,...lastPage.registros].map(x => x.id)).size,32);
  assert.equal(lastPage.cursor,null);
  await db.exec(await readFile(new URL("fase8/desactivar-bitacora.sql",root),"utf8"));
  await assert.rejects(journal("listar",token), /no autorizada/);
  assert.equal(await get("select count(*)::int as value from privado.nexo_fase8_bitacora"),32);
  assert.equal(await get("select count(*)::int as value from privado.nexo_fase5_permisos where activo"),priorPermissions);
  assert.deepEqual(await preserved(),before);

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

  await verifyOperationalBeta(token,before);

  await db.exec(await readFile(new URL("migracion-v1/desactivar.sql", root),"utf8"));
  await assert.rejects(identity("resolver",{token}), /no está habilitada/);
  assert.equal(await get("select public.web('fixture','sesion',$1) as value", [JSON.stringify({token:"sesion-original"})]), "legacy-1");
  assert.deepEqual(await preserved(), before);
});

async function verifyOperationalBeta(token,before) {
  await db.exec(await readFile(new URL("fase8/migrations/20261213073000_nexo_fase8_progol_operacion.sql",root),"utf8"));
  const progol=(action,data)=>get("select public.nexo_progol_operacion($1,$2,$3) as value",[action,JSON.stringify(data),snapshotSha]);
  const draft={ juego:"progol",concurso:8021,datos:{cierre:"2099-01-01T00:00:00Z",partidos:[{n:1,local:"Equipo A",visita:"Equipo B",p:{L:.5,E:.2,V:.3}}]} };
  await assert.rejects(progol("guardar",draft),/en pausa/);
  assert.equal(await get("select has_function_privilege('authenticated','public.nexo_progol_operacion(text,jsonb,text)','EXECUTE') as value"),false);
  await db.exec("update privado.nexo_progol_control set activo=true");
  await db.exec("create schema cron; create table cron.job(jobname text primary key,active boolean); insert into cron.job values ('progol',true)");
  await assert.rejects(progol("guardar",draft),/tarea histórica/);
  await db.exec("update cron.job set active=false where jobname='progol'");
  await get("select public.melate('fixture','progol_guardar',$1) as value",[JSON.stringify({...draft,concurso:8020})]);
  assert.deepEqual(await progol("guardar",draft),{cambios:1});
  const stored=await get("select to_jsonb(p) as value from public.progol p where concurso=8021");
  assert.deepEqual(stored.datos,await get("select datos as value from public.progol where concurso=8020"));
  assert.deepEqual(await progol("guardar",draft),{cambios:0});
  assert.deepEqual(await get("select to_jsonb(p) as value from public.progol p where concurso=8021"),stored);
  const results={concursos:[{juego:"progol",concurso:8021,resultados:{progol:"L",revancha:"V"}}]};
  assert.deepEqual(await progol("resultados",results),{cambios:1});
  assert.deepEqual(await progol("resultados",results),{cambios:0});
  assert.deepEqual(await progol("resultados",{concursos:[{...results.concursos[0],resultados:{progol:"E"}}]}),{cambios:1});
  assert.deepEqual(await get("select resultados as value from public.progol where concurso=8021"),{progol:"E",revancha:"V"});
  await db.exec("update public.progol set datos=jsonb_set(datos,'{cierre}','\"2000-01-01T00:00:00Z\"') where concurso=8021");
  assert.deepEqual(await progol("guardar",draft),{cambios:0});
  await db.exec("update privado.nexo_progol_control set activo=false");
  await assert.rejects(progol("resultados",results),/en pausa/);

  await db.exec(await readFile(new URL("fase8/migrations/20261213074000_nexo_fase8_beta_invitaciones.sql",root),"utf8"));
  const guest=(action,data)=>get("select public.nexo_fase8_invitados($1,$2,$3) as value",[action,JSON.stringify(data),snapshotSha]);
  assert.equal(await guest("administracion",{token}),null);
  await db.query("insert into privado.nexo_beta_invitadores values($1,true)",[account]);
  const id=randomUUID(), email="invitada@example.test";
  await db.query("insert into auth.users(id,email,invited_at) values($1,$2,now())",[id,email]);
  const made=await guest("crear",{token,email,dias:3});
  assert.match(made.codigo,/^[A-F0-9]{32}$/);
  assert.equal((await guest("administracion",{token})).invitaciones[0].codigo,undefined);
  assert.equal(await guest("reservar",{email:"distinto@example.test",codigo:made.codigo}),null);
  const attempt=await guest("reservar",{email,codigo:made.codigo});
  assert.match(attempt,/^[0-9a-f-]{36}$/);
  assert.equal(await guest("reservar",{email,codigo:made.codigo}),null);
  assert.equal(await guest("preparar",{id,intento:attempt}),true);
  assert.equal(await guest("activar",{id}),null);
  await db.query("update auth.users set email_confirmed_at=now() where id=$1",[id]);
  const credentials=await guest("activar",{id});
  assert.match(credentials.token,/^[0-9a-f]{64}$/);
  assert.equal(await guest("activar",{id}),null);
  const guestToken=credentials.token;
  assert.equal(await identity("resolver",{token:guestToken}),null);
  assert.equal(await guest("perfil",{token}),null);
  await assert.rejects(guest("administracion",{token:guestToken}),/Sesión no válida/);
  assert.deepEqual(await guest("bienvenida",{token:guestToken,valor:{nombre:"Invitada",privado:true}}),{ok:true});
  const onboarded=await guest("perfil",{token:guestToken});
  assert.equal(onboarded.nombre,"Invitada");
  assert.equal(onboarded.bienvenida,true);
  assert.equal(onboarded.equipo_fav,null);
  assert.equal(onboarded.experiencia_visual,null);
  const favorite={k:"7.1",nombre:"Guadalajara",liga:"Liga MX",intensidad:"poco"};
  const appearance={v:2,experiencia:"obsidian",origen:"usuario",ambiente:null,material:"auto",nivel:null,fx:null};
  await guest("fav",{token:guestToken,valor:favorite});
  await guest("experiencia",{token:guestToken,valor:appearance});
  assert.equal(await guest("correo",{token:guestToken}),email);
  await guest("suspender",{token,id});
  assert.equal(await guest("perfil",{token:guestToken}),null);
  await guest("reactivar",{token,id});
  assert.equal(await guest("perfil",{token:guestToken}),null);
  const fresh=await guest("sesion",{id});
  const restored=await guest("perfil",fresh);
  assert.equal(restored.bienvenida,true);
  assert.deepEqual(restored.equipo_fav,favorite);
  assert.deepEqual(restored.experiencia_visual,appearance);
  await guest("revocar_sesiones",{id});
  assert.equal(await guest("perfil",fresh),null);
  const revoked=await guest("crear",{token,email,dias:2});
  await guest("revocar",{token,id:revoked.id});
  assert.equal(await guest("reservar",{email,codigo:revoked.codigo}),null);
  const expiredInvite=await guest("crear",{token,email,dias:2});
  await db.query("update privado.nexo_beta_invitaciones set vence=now()-interval '1 day' where id=$1",[expiredInvite.id]);
  assert.equal(await guest("reservar",{email,codigo:expiredInvite.codigo}),null);
  assert.equal(await get("select count(*)::int as value from privado.nexo_beta_auditoria"),6);
  const otherGuest=randomUUID(), otherEmail="otra-invitada@example.test";
  await db.query("insert into auth.users(id,email,invited_at,email_confirmed_at) values($1,$2,now(),now())",[otherGuest,otherEmail]);
  const otherInvite=await guest("crear",{token,email:otherEmail,dias:1});
  const otherAttempt=await guest("reservar",{email:otherEmail,codigo:otherInvite.codigo});
  assert.equal(await guest("preparar",{id:otherGuest,intento:otherAttempt}),true);
  const otherCredentials=await guest("activar",{id:otherGuest});
  await guest("bienvenida",{...otherCredentials,id,valor:{nombre:"Otra invitada",privado:false}});
  assert.equal((await guest("perfil",otherCredentials)).nombre,"Otra invitada");
  assert.equal((await guest("perfil",await guest("sesion",{id}))).nombre,"Invitada");
  assert.equal(await get("select has_function_privilege('anon','public.nexo_fase8_invitados(text,jsonb,text)','EXECUTE') as value"),false);
  const journalBefore = await get("select jsonb_agg(to_jsonb(b) order by titular,id) as value from privado.nexo_fase8_bitacora b");
  await db.exec(await readFile(new URL("fase8/migrations/20261213075000_nexo_fase8_beta_bitacora.sql",root),"utf8"));
  assert.deepEqual(await get("select jsonb_agg(to_jsonb(b) order by titular,id) as value from privado.nexo_fase8_bitacora b"),journalBefore);
  await db.query("update privado.nexo_fase8_bitacora_permisos set activo=true where titular=$1 and capacidad='leer'",[account]);
  const historical = await get("select public.nexo_fase8_bitacora('listar',$1,$2) as value",[JSON.stringify({token}),snapshotSha]);
  assert.ok(historical.registros.length>0);
  assert.deepEqual(historical.permisos,["leer"]);
  assert.equal(await get("select has_function_privilege('service_role','privado.nexo_fase8_bitacora_operar(uuid,text,jsonb)','EXECUTE') as value"),false);
  const firstGuest=await guest("sesion",{id});
  const betaJournal=(action,credentials,data={})=>get("select public.nexo_beta_bitacora($1,$2,$3) as value",
    [action,JSON.stringify({ ...data,token:credentials.token }),snapshotSha]);
  await assert.rejects(betaJournal("listar",firstGuest),/no autorizada/);
  await assert.rejects(betaJournal("listar",{token}),/no autorizada/);
  for(const person of [id,otherGuest]){
    await db.query("insert into privado.nexo_beta_bitacora_permisos(auth_id,activo) values($1,true)",[person]);
    await db.query("insert into privado.nexo_fase8_bitacora_permisos values($1,'leer',true),($1,'crear',true),($1,'archivar',true)",[person]);
  }
  assert.equal(await betaJournal("permiso",firstGuest),true);
  const record={id:randomUUID(),fecha:"2026-12-12",concepto:"Registro de invitada",monto:12,cuota:1.75};
  const created=await betaJournal("crear",firstGuest,{...record,titular:otherGuest});
  assert.deepEqual(await betaJournal("crear",firstGuest,record),created);
  assert.equal(created.titular,undefined);
  assert.deepEqual((await betaJournal("listar",otherCredentials)).registros,[]);
  assert.equal(await betaJournal("archivar",otherCredentials,{id:record.id,version:1,archivado:true}),null);
  assert.equal((await betaJournal("listar",firstGuest)).registros[0].concepto,record.concepto);
  assert.equal((await betaJournal("archivar",firstGuest,{id:record.id,version:1,archivado:true})).archivado,true);
  assert.equal((await betaJournal("listar",firstGuest,{archivado:true})).registros.length,1);
  await assert.rejects(get("select public.nexo_fase8_bitacora('listar',$1,$2) as value",[JSON.stringify(firstGuest),snapshotSha]),/Sesión/);
  await db.exec(await readFile(new URL("fase8/desactivar-bitacora-invitados.sql",root),"utf8"));
  await assert.rejects(betaJournal("listar",firstGuest),/no autorizada/);
  assert.equal(await get("select count(*)::int as value from privado.nexo_fase8_bitacora where id=$1",[record.id]),1);
  assert.deepEqual(await get("select public.nexo_fase8_bitacora('listar',$1,$2) as value",[JSON.stringify({token}),snapshotSha]),historical);
  await verifyBetaPilot(guest,token,{before});
  assert.deepEqual(await preserved(),before);

}

async function verifyBetaPilot(guest,owner,{before}) {
  for(const file of ["20261213162000_nexo_fase8_beta_administracion.sql","20261213163000_nexo_fase8_beta_social.sql"]) {
    await db.exec(await readFile(new URL("fase8/migrations/"+file,root),"utf8"));
  }
  assert.deepEqual(await preserved(),before);
  assert.equal(await get("select altas_sociales as value from privado.nexo_beta_piloto_control"),false);
  await db.exec(await readFile(new URL("migrations/20261213205518_nexo_reanudar_invitacion.sql",root),"utf8"));
  const migration=await readFile(new URL("consolidacion/20261217010320_nexo_consolidacion_piloto.sql",root),"utf8");
  const rollback=await readFile(new URL("consolidacion/revertir-alta-miembro.sql",root),"utf8");
  await db.exec(migration);
  assert.equal(await get("select has_table_privilege('anon','privado.nexo_identidades','SELECT') as value"),false);
  assert.equal(await get("select count(*)::int as value from privado.nexo_capacidades_miembro"),29);
  assert.equal(await get("select count(*)::int as value from privado.nexo_beta_red_permisos"),0);
  const orphan=randomUUID(), orphanEmail="rescate@example.test";
  const nextInvite=()=>guest("crear",{token:owner,email:orphanEmail,dias:1});
  const orphanInvite=await nextInvite();
  const first=await guest("reservar",{email:orphanEmail,codigo:orphanInvite.codigo});
  await db.query("insert into auth.users(id,email,invited_at,email_confirmed_at) values($1,$2,now(),now())",[orphan,orphanEmail]);
  await guest("preparar",{id:orphan,intento:first});
  await db.query("update privado.nexo_beta_invitaciones set vence=now()-interval '1 hour' where id=$1",[orphanInvite.id]);
  const replacement=await nextInvite();
  const intent=await guest("reservar",{email:orphanEmail,codigo:replacement.codigo});
  const resume=(email)=>get("select public.nexo_reanudar_invitacion('reanudar',$1,$2) as value",
    [JSON.stringify({email,intento:intent}),snapshotSha]);
  assert.equal(await resume("otra@example.test"),false);
  assert.equal(await resume(orphanEmail),true);
  assert.equal(await resume(orphanEmail),true);
  assert.equal(await get("select revocada is not null as value from privado.nexo_beta_invitaciones where id=$1",[orphanInvite.id]),true);
  assert.equal(await guest("comprobar_alta",{id:orphan}),true);
  assert.equal(await get("select has_function_privilege('anon','public.nexo_reanudar_invitacion(text,jsonb,text)','EXECUTE') as value"),false);
  await db.exec("update privado.nexo_beta_piloto_control set altas_sociales=true,altas_bitacora=true");
  const users=[];
  const social=(action,session,data={})=>get("select public.nexo_fase5_social($1,$2,$3) as value",
    [action,JSON.stringify({...data,token:session}),snapshotSha]);
  for (const name of ["piloto_ana","piloto_beto","piloto_celia"]) {
    const id=randomUUID(), email=name+"@example.test";
    const inv=await guest("crear",{email,dias:1,token:owner});
    const intento=await guest("reservar",{email,codigo:inv.codigo});
    await db.query("insert into auth.users(id,email,invited_at,email_confirmed_at) values($1,$2,now(),now())",[id,email]);
    assert.equal(await guest("preparar",{id,intento}),true);
    const session=(await guest("activar",{id})).token;
    await guest("bienvenida",{token:session,valor:{nombre:name,privado:true}});
    await social("social_perfil_guardar",session,{consulta:name,privado:name==="piloto_ana",descubrible:true});
    const current=await social("social_perfil_leer",session);
    assert.equal(current.permisos.includes("social_moderar"),false);
    users.push({id,session,profile:current.perfil.id});
  }
  const [ana,beto,celia]=users;
  const catalog=await readFile(new URL("consolidacion/catalogo-roles.sql",root),"utf8");
  const {rows:roles}=await db.query(catalog);
  const member=roles.filter(row=>row.rol==="miembro").map(({dominio,capacidad})=>({dominio,capacidad}));
  const elevated=role=>roles.filter(row=>row.rol===role && !member.some(m=>m.dominio===row.dominio && m.capacidad===row.capacidad))
    .map(({dominio,capacidad})=>dominio+"."+capacidad);
  assert.deepEqual(elevated("moderador"),["personal_social.social_moderar"]);
  assert.deepEqual(elevated("administrador"),["administracion.invitar"]);
  assert.deepEqual(elevated("propietario"),["administracion.invitar","personal_social.social_moderar"]);
  for (const {id} of users) {
    const actual=await db.query(`select 'personal_social' dominio,capacidad from privado.nexo_fase5_permisos where auth_id=$1 and activo
      union all select 'personal_social',capacidad from unnest(array['perfil_texto','tema','fav']) capacidad
      union all select 'bitacora',capacidad from privado.nexo_fase8_bitacora_permisos where titular=$1 and activo
      union all select 'interacciones',capacidad from privado.nexo_fase8_interaccion_permisos where titular=$1 and activo
      union all select 'avisos','push' from privado.nexo_fase8_push_cuentas where titular=$1 and activo
      union all select 'administracion','invitar' from privado.nexo_beta_invitadores where auth_id=$1 and activo
      order by dominio,capacidad`,[id]);
    assert.deepEqual(actual.rows,member);
  }
  const diagnostic=await readFile(new URL("consolidacion/diagnostico-identidad.sql",root),"utf8");
  const parity=await get(diagnostic);
  assert.equal(parity.uuid_en_dos_origenes,0);
  assert.equal(parity.invitados_con_privilegios_elevados,0);
  assert.equal(parity.identidades_invitadas,5);
  assert.ok(parity.capacidades.some(row=>row.dominio==="administracion" && row.capacidad==="invitar"));
  await db.query("insert into privado.nexo_beta_invitadores(auth_id,activo) values($1,true)",[ana.id]);
  assert.equal((await get(diagnostic)).invitados_con_privilegios_elevados,1);
  await db.query("delete from privado.nexo_beta_invitadores where auth_id=$1",[ana.id]);
  await social("social_seguimiento",beto.session,{id:ana.profile,modo:"seguir"});
  const photo="/9j/";
  const postId=randomUUID();
  await post("publicar_permanente",ana.session,{id:postId,texto:"Análisis de Ana",visibilidad:"comunidad",foto:photo});
  assert.equal(await post("foto",beto.session,{id:postId}),null);
  await social("social_responder",ana.session,{id:beto.profile,modo:"aceptar"});
  assert.equal(await post("foto",beto.session,{id:postId}),photo);
  assert.equal(await post("foto",celia.session,{id:postId}),null);
  await social("social_guardado",beto.session,{id:postId,modo:"guardar"});
  const search=await social("social_personas",celia.session,{modo:"buscar",consulta:"piloto"});
  assert.deepEqual(search.lista.map(profile=>profile.alias),["piloto_ana","piloto_beto"]);
  const commentId=randomUUID();
  await comment("comentar",beto.session,{id:commentId,publicacion:postId,texto:"Comentario visible"});
  await comment("comentar",ana.session,{id:randomUUID(),publicacion:postId,padre:commentId,texto:"Respuesta visible"});
  assert.equal((await comment("comentarios_nexo",beto.session,{publicacion:postId})).lista[0].id,commentId);
  assert.match((await inbox("bandeja",beto.session)).lista.map(n=>n.titulo).join(" "),/Respondieron a tu comentario/);
  const interaction=(action,session,data={})=>get("select public.nexo_fase8_interacciones($1,$2,$3) as value",
    [action,JSON.stringify({...data,token:session}),snapshotSha]);
  const storyId=randomUUID();
  await interaction("publicar",ana.session,{id:storyId,texto:"Historia temporal",visibilidad:"seguidores"});
  assert.deepEqual((await interaction("historias",beto.session)).historias.map(s=>s.id),[storyId]);
  assert.deepEqual((await interaction("historias",celia.session)).historias,[]);
  await interaction("reaccionar",beto.session,{id:postId,activa:true});
  assert.equal((await interaction("reacciones",ana.session,{ids:[postId]})).reacciones[postId].total,1);
  await social("social_reporte",beto.session,{id:postId,tipo:"publicacion",motivo:"contenido",detalle:"Fixture"});
  await assert.rejects(social("social_moderacion",beto.session,{modo:"pendiente"}),/no autorizada/);
  const push=(action,session,data={})=>get("select public.nexo_fase8_push($1,$2,$3) as value",
    [action,JSON.stringify({...data,token:session}),snapshotSha]);
  await push("preferencias",celia.session,{tipos:["respuesta"],zona:"America/Mexico_City",desde:1320,hasta:420});
  assert.deepEqual((await push("estado",celia.session)).tipos,["respuesta"]);
  assert.notDeepEqual((await push("estado",ana.session)).tipos,["respuesta"]);
  await social("social_bloqueo",ana.session,{id:beto.profile,modo:"bloquear"});
  assert.equal(await post("foto",beto.session,{id:postId}),null);
  await guest("cerrar_sesiones",{token:owner,id:celia.id});
  assert.equal(await guest("perfil",{token:celia.session}),null);
  await guest("suspender",{token:owner,id:celia.id});
  assert.equal((await get(diagnostic)).invitadas_con_acceso,parity.invitadas_con_acceso-1);
  assert.ok((await get(diagnostic)).permisos_en_cuentas_no_activas>parity.permisos_en_cuentas_no_activas);
  assert.ok((await guest("administracion",{token:owner})).auditoria.some(event=>event.accion==="cerrar_sesiones"));
  assert.equal(await get("select has_function_privilege('anon','public.nexo_fase5_publicaciones(text,jsonb,text)','EXECUTE') as value"),false);
  assert.equal(await get("select habilitada as value from privado.nexo_identidades where auth_id=$1",[celia.id]),false);
  await db.exec(rollback);
  assert.equal(await get("select to_regclass('privado.nexo_identidades') is null as value"),true);
  assert.equal((await guest("perfil",{token:ana.session})).bienvenida,true);
  await db.exec(await readFile(new URL('fase8/desactivar-red-invitados.sql',root),'utf8'));
  await assert.rejects(social('social_perfil_leer',ana.session),/Sesión/);
  assert.equal(await get('select count(*)::int as value from privado.nexo_fase5_publicaciones where id=$1',[postId]),1);
}
