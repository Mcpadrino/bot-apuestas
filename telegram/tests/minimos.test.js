import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("ensayo 17 RPC y 27 tablas, conserva servicio y revierte los privilegios", async () => {
  const db = new PGlite();
  try {
    const sql = await readFile(new URL("../../supabase/consolidacion/ensayo-accesos-heredados.sql", import.meta.url),"utf8");
    const functions="admin bot comunidad conviene extras guru jugar mas melate notif opinion perfiles resultados senal terminos torneo web".split(" ");
    const tables="apuestas archivo avisos_bandeja avisos_marcas config cotizaciones estado_sistema logros mascota melate_registro monedas movimientos opiniones practica practica_piernas progol pronosticos publicaciones push_subs quiniela_picks quiniela_res reacciones retos senales uso usuarios votos".split(" ");
    await db.exec("create role anon; create role authenticated; create role service_role;");
    for (const name of functions) await db.exec("create function public."+name+"(op text) returns int language sql security definer as 'select 1';");
    for (const name of tables) await db.exec("create table public."+name+"(id int);");
    await db.exec("grant execute on all functions in schema public to service_role,anon,authenticated; grant all on all tables in schema public to anon,authenticated;");
    await db.exec(sql);
    assert.deepEqual((await db.query("select has_function_privilege('anon','public.web(text)','execute') as rpc, has_table_privilege('anon','public.usuarios','truncate') as tabla")).rows,[{rpc:true,tabla:true}]);
    await db.exec("revoke execute on function public.web(text) from service_role;");
    await assert.rejects(db.exec(sql), /servicio en web/);
    await db.exec("rollback");
  } finally { await db.close(); }
});
