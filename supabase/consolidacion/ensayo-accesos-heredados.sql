-- Solo en una restauración local. El ensayo completo siempre revierte los cambios.
-- Sustituir los consumidores anon antes de proponer un corte por objeto.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '2s';
do $$
declare
  f record;
  t record;
  firma text;
  tablas int := 0;
  funciones int := 0;
begin
  for f in
    select oid,proname,pg_get_function_identity_arguments(oid) as argumentos
    from pg_proc where pronamespace='public'::regnamespace and prosecdef and prokind='f'
      and proname in ('admin','bot','comunidad','conviene','extras','guru','jugar','mas',
        'melate','notif','opinion','perfiles','resultados','senal','terminos','torneo','web')
      and has_function_privilege('anon',oid,'EXECUTE')
  loop
    firma := format('public.%I(%s)',f.proname,f.argumentos);
    execute format('revoke execute on function %s from public, anon, authenticated',firma);
    if has_function_privilege('anon',f.oid,'EXECUTE')
      or has_function_privilege('authenticated',f.oid,'EXECUTE')
      or not has_function_privilege('service_role',f.oid,'EXECUTE') then
      raise exception 'Revisar acceso heredado o concesión explícita de servicio en %', f.proname;
    end if;
    funciones := funciones+1;
  end loop;
  for t in select oid,relname from pg_class where relnamespace='public'::regnamespace
    and relkind in ('r','p') and relname in
    ('apuestas','archivo','avisos_bandeja','avisos_marcas','config','cotizaciones','estado_sistema',
    'logros','mascota','melate_registro','monedas','movimientos','opiniones','practica','practica_piernas',
    'progol','pronosticos','publicaciones','push_subs','quiniela_picks','quiniela_res','reacciones','retos',
    'senales','uso','usuarios','votos') and has_table_privilege('anon',oid,'TRUNCATE')
  loop
    execute format('revoke truncate, references, trigger on table public.%I from public, anon, authenticated',t.relname);
    if has_table_privilege('anon',t.oid,'TRUNCATE,REFERENCES,TRIGGER')
      or has_table_privilege('authenticated',t.oid,'TRUNCATE,REFERENCES,TRIGGER') then
      raise exception 'Persisten privilegios heredados en %',t.relname;
    end if;
    tablas := tablas+1;
  end loop;
  if funciones<>17 or tablas<>27 then
    raise exception 'Diferencia de catálogo. Revisar las % funciones y % tablas encontradas.',funciones,tablas;
  end if;
end $$;
rollback;
