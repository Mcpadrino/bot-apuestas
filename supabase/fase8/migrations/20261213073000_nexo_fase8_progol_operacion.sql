begin;

create table privado.nexo_progol_control (
  unico boolean primary key default true check (unico),
  activo boolean not null default false
);
insert into privado.nexo_progol_control default values;
alter table privado.nexo_progol_control enable row level security;
revoke all on privado.nexo_progol_control from public,anon,authenticated,service_role;

create function public.nexo_progol_operacion(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  cambios integer := 0;
  filas integer;
  fila jsonb;
  juego_v text;
  concurso_v integer;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if not coalesce((select activo from privado.nexo_progol_control where unico for share),false) then
    raise exception 'Escritor de Progol en pausa.' using errcode='42501';
  end if;
  if to_regclass('cron.job') is not null then
    if not exists(select from cron.job where jobname='progol' and not active) then
      raise exception 'La tarea histórica de Progol sigue activa o no está identificada.' using errcode='42501';
    end if;
  end if;
  perform pg_advisory_xact_lock(24515);
  if p_accion='guardar' then
    juego_v := p_datos->>'juego';
    concurso_v := (p_datos->>'concurso')::int;
    if concurso_v is null or concurso_v<1 or juego_v is null or juego_v not in ('progol','media','protouch')
      or jsonb_typeof(p_datos->'datos') is distinct from 'object' or octet_length((p_datos->'datos')::text)>80000 then
      raise exception 'Concurso inválido.' using errcode='22023';
    end if;
    insert into public.progol (juego,concurso,datos) values(juego_v,concurso_v,p_datos->'datos')
    on conflict (juego,concurso) do update set datos=excluded.datos, actualizado=now()
      where public.progol.datos is distinct from excluded.datos
        and now()<coalesce((public.progol.datos->>'cierre')::timestamptz,now()+interval '1 day');
    get diagnostics cambios=row_count;
  elsif p_accion='resultados' then
    if jsonb_typeof(p_datos->'concursos') is distinct from 'array'
      or jsonb_array_length(p_datos->'concursos')>30 or octet_length(p_datos::text)>120000 then
      raise exception 'Resultados inválidos.' using errcode='22023';
    end if;
    for fila in select value from jsonb_array_elements(p_datos->'concursos') loop
      juego_v := fila->>'juego';
      concurso_v := (fila->>'concurso')::int;
      if concurso_v is null or concurso_v<1 or juego_v is null or juego_v not in ('progol','media','protouch')
        or jsonb_typeof(fila->'resultados') is distinct from 'object' then
        raise exception 'Resultado inválido.' using errcode='22023';
      end if;
      update public.progol set resultados=coalesce(resultados,'{}'::jsonb)||(fila->'resultados'),actualizado=now()
        where juego=juego_v and concurso=concurso_v
          and resultados is distinct from coalesce(resultados,'{}'::jsonb)||(fila->'resultados');
      get diagnostics filas=row_count;
      cambios := cambios+filas;
    end loop;
  else raise exception 'Operación inválida.' using errcode='22023';
  end if;
  return jsonb_build_object('cambios',cambios);
end $$;

revoke execute on function public.nexo_progol_operacion(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_progol_operacion(text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
