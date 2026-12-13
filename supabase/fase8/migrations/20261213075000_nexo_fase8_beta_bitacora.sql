begin;

-- Ambas tablas son de Nexo. Cada titular histórico ya referencia indirectamente auth.users.
alter table privado.nexo_fase8_bitacora
  add constraint nexo_fase8_bitacora_auth_fk foreign key (titular) references auth.users(id) not valid;
alter table privado.nexo_fase8_bitacora_permisos
  add constraint nexo_fase8_bitacora_permisos_auth_fk foreign key (titular) references auth.users(id) not valid;
alter table privado.nexo_fase8_bitacora validate constraint nexo_fase8_bitacora_auth_fk;
alter table privado.nexo_fase8_bitacora_permisos validate constraint nexo_fase8_bitacora_permisos_auth_fk;
alter table privado.nexo_fase8_bitacora drop constraint nexo_fase8_bitacora_titular_fkey;
alter table privado.nexo_fase8_bitacora_permisos drop constraint nexo_fase8_bitacora_permisos_titular_fkey;

create table privado.nexo_beta_bitacora_permisos (
  auth_id uuid primary key references privado.nexo_beta_invitados(auth_id),
  activo boolean not null default false
);
alter table privado.nexo_beta_bitacora_permisos enable row level security;
revoke all on privado.nexo_beta_bitacora_permisos from public,anon,authenticated,service_role;

create function privado.nexo_fase8_bitacora_operar(actor uuid,p_accion text,p_datos jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  permiso text := case p_accion
    when 'listar' then 'leer' when 'crear' then 'crear' when 'movimiento' then 'movimientos'
    when 'editar' then 'editar' when 'resultado' then 'resultados' when 'archivar' then 'archivar' end;
  clave uuid := (p_datos->>'id')::uuid;
  fila privado.nexo_fase8_bitacora;
  clase text;
  estado text := p_datos->>'resultado';
  texto text := btrim(p_datos->>'concepto');
  importe numeric;
  precio numeric;
  dia date;
  archivo boolean := coalesce((p_datos->>'archivado')::boolean,false);
  cursor_fecha timestamptz := (p_datos#>>'{cursor,creado}')::timestamptz;
  cursor_id uuid := (p_datos#>>'{cursor,id}')::uuid;
  datos jsonb;
  resumen jsonb;
begin
  if permiso is null then raise exception 'Operación inválida.' using errcode='22023'; end if;
  perform 1 from privado.nexo_fase8_bitacora_permisos
    where titular=actor and capacidad='leer' and activo for share;
  if not found then raise exception 'Bitácora no autorizada.' using errcode='42501'; end if;
  if permiso<>'leer' then
    perform 1 from privado.nexo_fase8_bitacora_permisos
      where titular=actor and capacidad=permiso and activo for share;
    if not found then raise exception 'Acción no autorizada.' using errcode='42501'; end if;
  end if;

  if p_accion='listar' then
    if (cursor_fecha is null) <> (cursor_id is null) then
      raise exception 'Cursor inválido.' using errcode='22023';
    end if;
    with pagina as (
      select b.* from privado.nexo_fase8_bitacora b
      where titular=actor and archivado=archivo
        and (cursor_id is null or (b.creado,b.id)<(cursor_fecha,cursor_id))
      order by b.creado desc,b.id desc limit 31
    ), filas as (
      select * from pagina order by creado desc,id desc limit 30
    )
    select jsonb_build_object(
      'registros',coalesce((select jsonb_agg(to_jsonb(f)-'titular' order by f.creado desc,f.id desc) from filas f),'[]'::jsonb),
      'cursor',case when (select count(*) from pagina)>30 then
        (select jsonb_build_object('creado',creado,'id',id) from filas order by creado,id limit 1) end
    ) into datos;
    select jsonb_build_object(
      'ganadas',count(*) filter (where resultado='ganada'),
      'perdidas',count(*) filter (where resultado='perdida'),
      'nulas',count(*) filter (where resultado='nula'),
      'pendientes',count(*) filter (where resultado='pendiente'),
      'neto',coalesce(round(sum(case resultado when 'ganada' then monto*(cuota-1) when 'perdida' then -monto else 0 end),2),0),
      'movimientos',coalesce(sum(case tipo when 'deposito' then monto when 'retiro' then -monto else 0 end),0)
    ) into resumen from privado.nexo_fase8_bitacora where titular=actor and not archivado;
    return datos || jsonb_build_object('resumen',resumen,'permisos',
      (select jsonb_agg(capacidad order by capacidad) from privado.nexo_fase8_bitacora_permisos where titular=actor and activo));
  end if;

  if clave is null then raise exception 'Identificador requerido.' using errcode='22023'; end if;
  if p_accion in ('crear','movimiento') then
    clase := case when p_accion='crear' then 'apuesta' else p_datos->>'tipo' end;
    if p_accion='movimiento' and (clase is null or clase not in ('deposito','retiro')) then
      raise exception 'Movimiento inválido.' using errcode='22023';
    end if;
  else
    select * into fila from privado.nexo_fase8_bitacora where titular=actor and id=clave for update;
    if not found then return null; end if;
    if fila.version is distinct from (p_datos->>'version')::integer then return '{"conflicto":true}'::jsonb; end if;
    if fila.archivado and p_accion<>'archivar' then return '{"conflicto":true}'::jsonb; end if;
    clase := fila.tipo;
  end if;

  if p_accion in ('crear','editar','movimiento') then
    dia := (p_datos->>'fecha')::date;
    importe := (p_datos->>'monto')::numeric;
    if dia is null or dia<date '1900-01-01' or dia>date '2200-01-01'
       or jsonb_typeof(p_datos->'concepto') is distinct from 'string'
       or char_length(texto) not between 1 and 160
       or jsonb_typeof(p_datos->'monto') is distinct from 'number'
       or importe not between .01 and 99999999 or round(importe,2)<>importe then
      raise exception 'Registro inválido.' using errcode='22023';
    end if;
    if clase='apuesta' then
      precio := (p_datos->>'cuota')::numeric;
      if jsonb_typeof(p_datos->'cuota') is distinct from 'number'
         or precio not between 1.001 and 1000 or round(precio,3)<>precio then
        raise exception 'Momio decimal inválido.' using errcode='22023';
      end if;
    end if;
  end if;

  if p_accion in ('crear','movimiento') then
    insert into privado.nexo_fase8_bitacora (titular,id,tipo,fecha,concepto,monto,cuota,resultado)
    values (actor,clave,clase,dia,texto,importe,precio,case when clase='apuesta' then 'pendiente' end)
    on conflict (titular,id) do nothing returning * into fila;
    if not found then
      select * into strict fila from privado.nexo_fase8_bitacora where titular=actor and id=clave;
      if (fila.tipo,fila.fecha,fila.concepto,fila.monto,fila.cuota)
         is distinct from (clase,dia,texto,importe,precio) then return '{"conflicto":true}'::jsonb; end if;
    end if;
  elsif p_accion='editar' then
    update privado.nexo_fase8_bitacora set fecha=dia,concepto=texto,monto=importe,cuota=precio,version=version+1
      where titular=actor and id=clave returning * into fila;
  elsif p_accion='resultado' then
    if clase<>'apuesta' or estado is null or estado not in ('pendiente','ganada','perdida','nula') then
      raise exception 'Resultado inválido.' using errcode='22023';
    end if;
    update privado.nexo_fase8_bitacora set resultado=estado,version=version+1
      where titular=actor and id=clave returning * into fila;
  else
    if jsonb_typeof(p_datos->'archivado') is distinct from 'boolean' then
      raise exception 'Estado de archivo inválido.' using errcode='22023';
    end if;
    update privado.nexo_fase8_bitacora set archivado=archivo,version=version+1
      where titular=actor and id=clave returning * into fila;
  end if;
  return to_jsonb(fila)-'titular';
end $$;

revoke execute on function privado.nexo_fase8_bitacora_operar(uuid,text,jsonb) from public,anon,authenticated,service_role;

create or replace function public.nexo_fase8_bitacora(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language sql security definer set search_path='' as $$
  select privado.nexo_fase8_bitacora_operar(privado.social_actor(p_datos,p_respaldo),p_accion,p_datos)
$$;

create function public.nexo_beta_bitacora(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  select s.auth_id into actor from privado.nexo_beta_sesiones s
    join auth.users a on a.id=s.auth_id and a.deleted_at is null and a.email_confirmed_at is not null
    join privado.nexo_beta_invitados g on g.auth_id=s.auth_id and g.suspendida is null
    join privado.nexo_beta_bitacora_permisos p on p.auth_id=s.auth_id and p.activo
    where s.hash=encode(extensions.digest(coalesce(p_datos->>'token',''),'sha256'),'hex')
      and s.vence>now() for share of g,p;
  if not found then raise exception 'Bitácora de invitado no autorizada.' using errcode='42501'; end if;
  if p_accion='permiso' then
    return to_jsonb(exists(select from privado.nexo_fase8_bitacora_permisos
      where titular=actor and capacidad='leer' and activo));
  end if;
  return privado.nexo_fase8_bitacora_operar(actor,p_accion,p_datos);
end $$;

revoke execute on function public.nexo_beta_bitacora(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_beta_bitacora(text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
