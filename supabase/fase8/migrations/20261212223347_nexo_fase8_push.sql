begin;

create table privado.nexo_fase8_push_cuentas (
  titular uuid primary key references privado.nexo_v1_cuentas(auth_id),
  activo boolean not null default false,
  tipos text[] not null default '{}'
    check (tipos <@ array['comentario','respuesta','seguidor','solicitud','seguimiento_aceptado']),
  zona text not null default 'America/Mexico_City',
  silencio_desde smallint,
  silencio_hasta smallint,
  prueba_programada timestamptz,
  check ((silencio_desde is null and silencio_hasta is null)
      or (silencio_desde between 0 and 1439 and silencio_hasta between 0 and 1439
          and silencio_desde is not null and silencio_hasta is not null and silencio_desde<>silencio_hasta))
);

create table privado.nexo_fase8_push_dispositivos (
  titular uuid references privado.nexo_fase8_push_cuentas(titular),
  id uuid,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 40),
  endpoint text unique check (char_length(endpoint)<=800 and endpoint like 'https://%'),
  p256dh text check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  activado timestamptz not null default now(),
  primary key(titular,id),
  check ((endpoint is null and p256dh is null and auth is null)
    or (endpoint is not null and p256dh is not null and auth is not null))
);

create table privado.nexo_fase8_push_cola (
  titular uuid,
  dispositivo uuid,
  llave text,
  tipo text not null check (tipo in ('prueba','comentario','respuesta','seguidor','solicitud','seguimiento_aceptado')),
  aviso uuid references privado.social_avisos(id) on delete cascade,
  creado timestamptz not null default now(),
  siguiente timestamptz not null default now(),
  intentos smallint not null default 0,
  despacho uuid,
  terminado boolean not null default false,
  primary key(titular,dispositivo,llave),
  foreign key(titular,dispositivo) references privado.nexo_fase8_push_dispositivos(titular,id),
  check ((tipo='prueba')=(aviso is null))
);
create index nexo_fase8_push_pendientes on privado.nexo_fase8_push_cola(siguiente) where not terminado;
alter table privado.nexo_fase8_push_cuentas enable row level security;
alter table privado.nexo_fase8_push_dispositivos enable row level security;
alter table privado.nexo_fase8_push_cola enable row level security;
revoke all on privado.nexo_fase8_push_cuentas,privado.nexo_fase8_push_dispositivos,privado.nexo_fase8_push_cola
  from public,anon,authenticated,service_role;

create function privado.nexo_push_silencio(zona text, desde int, hasta int, instante timestamptz)
returns boolean language sql stable set search_path='' as $$
  select case when desde is null then false when desde<hasta then minuto>=desde and minuto<hasta
    else minuto>=desde or minuto<hasta end
  from (select floor(extract(epoch from (instante at time zone zona)::time)/60) as minuto) h
$$;
revoke execute on function privado.nexo_push_silencio(text,int,int,timestamptz)
  from public,anon,authenticated,service_role;

create function public.nexo_fase8_push(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  dispositivo uuid := (p_datos->>'id')::uuid;
  cuenta privado.nexo_fase8_push_cuentas;
  selecciones text[];
  zona_v text := p_datos->>'zona';
  desde int := (p_datos->>'desde')::int;
  hasta int := (p_datos->>'hasta')::int;
begin
  select * into cuenta from privado.nexo_fase8_push_cuentas where titular=actor and activo for update;
  if not found then raise exception 'Push no autorizado.' using errcode='42501'; end if;
  if p_accion='estado' then
    return jsonb_build_object('tipos',cuenta.tipos,'zona',cuenta.zona,'desde',cuenta.silencio_desde,'hasta',cuenta.silencio_hasta,
      'dispositivos',coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) order by activado desc)
        from privado.nexo_fase8_push_dispositivos where titular=actor and endpoint is not null),'[]'::jsonb));
  elsif p_accion='destino' then
    return (select case
      when a.tipo='solicitud' then jsonb_build_object('tipo','solicitudes')
      when a.tipo in ('seguidor','seguimiento_aceptado') then jsonb_build_object('tipo','perfil','perfil',i.id)
      else jsonb_build_object('tipo','comentario','publicacion',p.id,'texto',p.texto,
        'comentario',m.texto,'respuesta',a.tipo='respuesta') end
      from privado.social_avisos a join privado.social_identidades i on i.auth_id=a.origen
      left join privado.nexo_fase5_comentarios m on m.id=a.evento and a.tipo in ('comentario','respuesta')
      left join privado.nexo_fase5_publicaciones p on p.id=m.publicacion
      where a.id=dispositivo and a.destino=actor and privado.social_aviso_visible(a));
  elsif p_accion='preferencias' then
    if jsonb_typeof(p_datos->'tipos') is distinct from 'array' or jsonb_array_length(p_datos->'tipos')>5
       or not exists (select from pg_timezone_names where name=zona_v) then
      raise exception 'Preferencias inválidas.' using errcode='22023';
    end if;
    select array(select distinct value from jsonb_array_elements_text(p_datos->'tipos') order by value) into selecciones;
    update privado.nexo_fase8_push_cuentas set tipos=selecciones,zona=zona_v,silencio_desde=desde,silencio_hasta=hasta where titular=actor;
  elsif dispositivo is null then
    raise exception 'Identificador requerido.' using errcode='22023';
  elsif p_accion='alta' then
    if not exists (select from privado.nexo_fase8_push_dispositivos where titular=actor and id=dispositivo and endpoint is not null)
       and (select count(*) from privado.nexo_fase8_push_dispositivos where titular=actor and endpoint is not null)>=5 then
      return '{"limite":true}'::jsonb;
    end if;
    begin
      insert into privado.nexo_fase8_push_dispositivos(titular,id,nombre,endpoint,p256dh,auth)
      values (actor,dispositivo,btrim(p_datos->>'nombre'),p_datos->>'endpoint',p_datos->>'p256dh',p_datos->>'auth')
      on conflict (titular,id) do update
        set nombre=excluded.nombre,endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth,
            activado=case when nexo_fase8_push_dispositivos.endpoint is distinct from excluded.endpoint then now()
              else nexo_fase8_push_dispositivos.activado end;
    exception when unique_violation then return '{"conflicto":true}'::jsonb;
    end;
  elsif p_accion='baja' then
    update privado.nexo_fase8_push_dispositivos set endpoint=null,p256dh=null,auth=null where titular=actor and id=dispositivo;
  elsif p_accion='prueba' then
    if cuenta.prueba_programada>now()-interval '2 minutes' then return '{"limite":true}'::jsonb; end if;
    if not exists (select from privado.nexo_fase8_push_dispositivos where titular=actor and id=dispositivo and endpoint is not null)
      then return null; end if;
    update privado.nexo_fase8_push_cuentas set prueba_programada=now() where titular=actor;
    insert into privado.nexo_fase8_push_cola(titular,dispositivo,llave,tipo,siguiente)
    values (actor,dispositivo,'prueba:'||gen_random_uuid()::text,'prueba',now()+interval '15 seconds');
    return jsonb_build_object('programada',true);
  else
    raise exception 'Operación inválida.' using errcode='22023';
  end if;
  return '{"ok":true}'::jsonb;
end $$;

create function public.nexo_fase8_push_job(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  resultado jsonb;
  lote uuid := gen_random_uuid();
  recibido uuid := (p_datos->>'despacho')::uuid;
  entrega privado.nexo_fase8_push_cola;
begin
  if not coalesce((select activo and respaldo_sha=p_respaldo from privado.nexo_v1_control where unico),false) then
    raise exception 'Entrega no autorizada.' using errcode='42501';
  end if;
  if p_accion='lote' then
    insert into privado.nexo_fase8_push_cola(titular,dispositivo,llave,tipo,aviso,creado)
    select a.destino,d.id,'social:'||a.id::text,a.tipo,a.id,a.creado
    from privado.social_avisos a
      join privado.nexo_fase8_push_cuentas c on c.titular=a.destino and c.activo and a.tipo=any(c.tipos)
      join privado.nexo_fase8_push_dispositivos d on d.titular=a.destino and d.endpoint is not null and d.activado<=a.creado
    where a.leido is null and a.creado>now()-interval '24 hours' and privado.social_aviso_visible(a)
      and not exists (select from privado.nexo_fase8_push_cola q
        where q.titular=a.destino and q.dispositivo=d.id and q.llave='social:'||a.id::text)
    order by a.creado limit 200 on conflict do nothing;
    with reserva as (
      select q.titular,q.dispositivo,q.llave
      from privado.nexo_fase8_push_cola q
        join privado.nexo_fase8_push_cuentas c on c.titular=q.titular and c.activo
        join privado.nexo_fase8_push_dispositivos d on d.titular=q.titular and d.id=q.dispositivo
      where d.endpoint is not null and q.creado>=d.activado and q.creado>now()-interval '24 hours'
        and not q.terminado and q.intentos<3 and q.siguiente<=now()
        and (q.tipo='prueba' or (q.tipo=any(c.tipos) and exists (
            select from privado.social_avisos a where a.id=q.aviso and a.leido is null and privado.social_aviso_visible(a))))
        and not privado.nexo_push_silencio(c.zona,c.silencio_desde,c.silencio_hasta,now())
      order by q.siguiente,q.llave for update of q skip locked limit 15
    ), tomadas as (
      update privado.nexo_fase8_push_cola q set despacho=lote,intentos=q.intentos+1,siguiente=now()+interval '3 minutes'
      from reserva r where (q.titular,q.dispositivo,q.llave)=(r.titular,r.dispositivo,r.llave) returning q.*
    )
    select coalesce(jsonb_agg(jsonb_build_object('despacho',q.despacho,'dispositivo',q.dispositivo,
      'llave',q.llave,'tipo',q.tipo,'aviso',q.aviso,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth)),'[]'::jsonb)
    into resultado from tomadas q join privado.nexo_fase8_push_dispositivos d on (d.titular,d.id)=(q.titular,q.dispositivo);
    return resultado;
  elsif p_accion='confirma' and p_datos->>'estado' in ('enviado','expirado','reintentar','descartar') then
    update privado.nexo_fase8_push_cola set terminado=(p_datos->>'estado'<>'reintentar'),despacho=null
    where despacho=recibido and dispositivo=(p_datos->>'dispositivo')::uuid and llave=p_datos->>'llave'
    returning * into entrega;
    if found and p_datos->>'estado'='expirado' then
      update privado.nexo_fase8_push_dispositivos set endpoint=null,p256dh=null,auth=null
      where titular=entrega.titular and id=entrega.dispositivo and endpoint=p_datos->>'endpoint';
    end if;
    return '{"ok":true}'::jsonb;
  end if;
  raise exception 'Operación inválida.' using errcode='22023';
end $$;

revoke execute on function public.nexo_fase8_push(text,jsonb,text),public.nexo_fase8_push_job(text,jsonb,text)
  from public,anon,authenticated;
grant execute on function public.nexo_fase8_push(text,jsonb,text),public.nexo_fase8_push_job(text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
