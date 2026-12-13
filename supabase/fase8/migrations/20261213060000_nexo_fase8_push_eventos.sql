begin;

alter table privado.nexo_fase8_push_cuentas add column tipos_eventos text[] not null default '{}'
  check (tipos_eventos <@ array['resultado','noticia','cuenta']);

create table privado.nexo_fase8_push_fuentes (
  tipo text check (tipo in ('resultado','noticia')),
  ruta text check (ruta ~ '^[a-z0-9.-]{1,20}/[a-z0-9.-]{1,28}$'),
  equipo text check (equipo ~ '^[0-9]{1,16}$'),
  siguiente timestamptz not null default now(),
  turno uuid,
  iniciada boolean not null default false,
  primary key(tipo,ruta,equipo)
);
create table privado.nexo_fase8_push_vistos (
  tipo text,
  ruta text,
  equipo text,
  referencia text check (referencia ~ '^[0-9]{1,20}$'),
  visto timestamptz not null default now(),
  primary key(tipo,ruta,equipo,referencia),
  foreign key(tipo,ruta,equipo) references privado.nexo_fase8_push_fuentes(tipo,ruta,equipo)
);
create table privado.nexo_fase8_push_eventos (
  id uuid primary key default gen_random_uuid(),
  titular uuid not null references privado.nexo_fase8_push_cuentas(titular),
  tipo text not null check (tipo in ('resultado','noticia','cuenta')),
  referencia text not null check (char_length(referencia) between 1 and 80),
  detalle jsonb not null check (jsonb_typeof(detalle)='object' and octet_length(detalle::text)<4096),
  creado timestamptz not null default now(),
  unique(titular,tipo,referencia)
);
create index nexo_fase8_eventos_recientes on privado.nexo_fase8_push_eventos(creado);
alter table privado.nexo_fase8_push_fuentes enable row level security;
alter table privado.nexo_fase8_push_vistos enable row level security;
alter table privado.nexo_fase8_push_eventos enable row level security;
revoke all on privado.nexo_fase8_push_fuentes,privado.nexo_fase8_push_vistos,privado.nexo_fase8_push_eventos
  from public,anon,authenticated,service_role;

alter table privado.nexo_fase8_push_cola
  add column evento uuid references privado.nexo_fase8_push_eventos(id),
  drop constraint nexo_fase8_push_cola_tipo_check,
  drop constraint nexo_fase8_push_cola_check,
  add constraint nexo_fase8_push_cola_origen check (
    (tipo='prueba' and aviso is null and evento is null)
    or (tipo in ('comentario','respuesta','seguidor','solicitud','seguimiento_aceptado') and aviso is not null and evento is null)
    or (tipo in ('resultado','noticia','cuenta') and aviso is null and evento is not null)
  );

create view privado.nexo_push_favoritos as
  select c.titular,p.tipo,eq->>'ruta' as ruta,eq->>'id' as equipo
  from privado.nexo_fase8_push_cuentas c
  join privado.nexo_v1_cuentas v on v.auth_id=c.titular
  join public.usuarios u on u.chat_id=v.usuario and u.activo
  left join privado.nexo_fase5_personal m on m.auth_id=v.auth_id
  cross join lateral (select coalesce(m.equipo,u.equipo_fav) eq) f
  cross join lateral unnest(c.tipos_eventos) p(tipo)
  where c.activo and p.tipo in ('resultado','noticia')
    and f.eq->>'ruta' ~ '^[a-z0-9.-]{1,20}/[a-z0-9.-]{1,28}$' and f.eq->>'id' ~ '^[0-9]{1,16}$'
    and exists (select from privado.nexo_fase8_push_dispositivos d where d.titular=c.titular and d.endpoint is not null);
revoke all on privado.nexo_push_favoritos from public,anon,authenticated,service_role;

create function public.nexo_fase8_push_eventos_usuario(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  selecciones text[];
  respuesta jsonb;
begin
  if not exists (select from privado.nexo_fase8_push_cuentas where titular=actor and activo for update) then
    raise exception 'Push no autorizado.' using errcode='42501';
  end if;
  if p_accion='estado' then
    respuesta := public.nexo_fase8_push('estado',p_datos,p_respaldo);
    return respuesta || jsonb_build_object('tipos',(respuesta->'tipos') ||
      (select to_jsonb(tipos_eventos) from privado.nexo_fase8_push_cuentas where titular=actor), 'eventos',true);
  elsif p_accion='preferencias' then
    if jsonb_typeof(p_datos->'tipos') is distinct from 'array' or jsonb_array_length(p_datos->'tipos')>8 then
      raise exception 'Preferencias inválidas.' using errcode='22023';
    end if;
    select array(select distinct value from jsonb_array_elements_text(p_datos->'tipos')) into selecciones;
    if not selecciones <@ array['comentario','respuesta','seguidor','solicitud','seguimiento_aceptado','resultado','noticia','cuenta'] then
      raise exception 'Preferencias inválidas.' using errcode='22023';
    end if;
    respuesta := public.nexo_fase8_push('preferencias',p_datos || jsonb_build_object('tipos',
      array(select t from unnest(selecciones) t where t not in ('resultado','noticia','cuenta'))),p_respaldo);
    update privado.nexo_fase8_push_cuentas set tipos_eventos=
      array(select t from unnest(selecciones) t where t in ('resultado','noticia','cuenta')) where titular=actor;
    return respuesta;
  elsif p_accion='destino' then
    select e.detalle || jsonb_build_object('tipo',e.tipo) into respuesta
    from privado.nexo_fase8_push_eventos e where e.id=(p_datos->>'id')::uuid and e.titular=actor
      and (e.tipo='cuenta' or exists (
        select from privado.nexo_push_favoritos f where f.titular=actor and f.tipo=e.tipo
          and f.ruta=e.detalle->>'ruta' and f.equipo=e.detalle->>'equipo'));
    return coalesce(respuesta,public.nexo_fase8_push('destino',p_datos,p_respaldo));
  end if;
  raise exception 'Operación inválida.' using errcode='22023';
end $$;

create function public.nexo_fase8_push_eventos_job(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  despacho_id uuid := gen_random_uuid();
  fuente privado.nexo_fase8_push_fuentes;
  respuesta jsonb;
begin
  if not coalesce((select activo and respaldo_sha=p_respaldo from privado.nexo_v1_control where unico),false) then
    raise exception 'Entrega no autorizada.' using errcode='42501';
  end if;
  if p_accion='agenda' then
    insert into privado.nexo_fase8_push_fuentes(tipo,ruta,equipo)
      select distinct tipo,ruta,equipo from privado.nexo_push_favoritos on conflict do nothing;
    with reserva as (
      select f.tipo,f.ruta,f.equipo from privado.nexo_fase8_push_fuentes f
      where f.siguiente<=now() and exists (select from privado.nexo_push_favoritos p
        where (p.tipo,p.ruta,p.equipo)=(f.tipo,f.ruta,f.equipo))
      order by f.siguiente,f.tipo,f.ruta,f.equipo for update of f skip locked limit 3
    ), turnos as (
      update privado.nexo_fase8_push_fuentes f set turno=gen_random_uuid(),siguiente=now()+interval '5 minutes'
      from reserva r where (f.tipo,f.ruta,f.equipo)=(r.tipo,r.ruta,r.equipo)
      returning f.tipo,f.ruta,f.equipo,f.turno
    )
    select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into respuesta from turnos t;
    return respuesta;
  elsif p_accion='registrar' then
    select * into fuente from privado.nexo_fase8_push_fuentes f
    where (f.tipo,f.ruta,f.equipo)=(p_datos->>'tipo',p_datos->>'ruta',p_datos->>'equipo')
      and f.turno=(p_datos->>'turno')::uuid and f.siguiente>now() for update;
    if not found then return '{"ok":false}'::jsonb; end if;
    if jsonb_typeof(p_datos->'eventos') is distinct from 'array' or jsonb_array_length(p_datos->'eventos')>12 then
      raise exception 'Eventos inválidos.' using errcode='22023';
    end if;
    with candidatos as (
      select distinct on (item->>'id') item->>'id' as ref,item
      from jsonb_array_elements(p_datos->'eventos') item
      where item->>'id' ~ '^[0-9]{1,20}$' and (fuente.tipo='resultado' or
        (char_length(item->>'titulo') between 1 and 240 and char_length(item->>'enlace')<=600
         and item->>'enlace' ~ '^https://(www|espndeportes)\.espn\.com(\.mx)?/[^[:space:]]+$'))
      order by item->>'id'
    ), nuevos as (
      insert into privado.nexo_fase8_push_vistos(tipo,ruta,equipo,referencia)
      select fuente.tipo,fuente.ruta,fuente.equipo,c.ref from candidatos c
      on conflict do nothing returning referencia
    )
    insert into privado.nexo_fase8_push_eventos(titular,tipo,referencia,detalle)
      select f.titular,fuente.tipo,fuente.ruta||':'||c.ref,
        jsonb_build_object('ruta',fuente.ruta,'equipo',fuente.equipo,'id',c.ref) ||
          case when fuente.tipo='noticia' then jsonb_build_object('titulo',c.item->>'titulo','enlace',c.item->>'enlace') else '{}'::jsonb end
      from nuevos n join candidatos c on c.ref=n.referencia
      join privado.nexo_push_favoritos f on (f.tipo,f.ruta,f.equipo)=(fuente.tipo,fuente.ruta,fuente.equipo)
      where fuente.iniciada
      on conflict do nothing;
    update privado.nexo_fase8_push_fuentes set iniciada=true,turno=null,
      siguiente=now()+case when fuente.tipo='resultado' then interval '15 minutes' else interval '1 hour' end
      where (tipo,ruta,equipo)=(fuente.tipo,fuente.ruta,fuente.equipo);
    return '{"ok":true}'::jsonb;
  elsif p_accion='cuenta' then
    insert into privado.nexo_fase8_push_eventos(titular,tipo,referencia,detalle)
    select c.titular,'cuenta','clave:' || (p_datos->>'cambio'),'{}'::jsonb
    from privado.nexo_fase8_push_cuentas c join privado.nexo_v1_cuentas v on v.auth_id=c.titular
    join public.usuarios u on u.chat_id=v.usuario and u.activo
    where c.activo and c.titular=(p_datos->>'id')::uuid and 'cuenta'=any(c.tipos_eventos)
      and p_datos->>'cambio' ~ '^[0-9T:Z+.\-]{20,40}$'
    on conflict do nothing;
    return '{"ok":true}'::jsonb;
  elsif p_accion='lote' then
    insert into privado.nexo_fase8_push_cola(titular,dispositivo,llave,tipo,evento,creado)
    select e.titular,d.id,'evento:'||e.id::text,e.tipo,e.id,e.creado from privado.nexo_fase8_push_eventos e
    join privado.nexo_fase8_push_cuentas c on c.titular=e.titular and c.activo and e.tipo=any(c.tipos_eventos)
    join privado.nexo_fase8_push_dispositivos d on d.titular=e.titular and d.endpoint is not null and d.activado<=e.creado
    where e.creado>now()-interval '24 hours' and not exists (select from privado.nexo_fase8_push_cola q
      where (q.titular,q.dispositivo,q.llave)=(e.titular,d.id,'evento:'||e.id::text))
    order by e.creado limit 200 on conflict do nothing;
    with reserva as (
      select q.titular,q.dispositivo,q.llave from privado.nexo_fase8_push_cola q
      join privado.nexo_fase8_push_eventos e on e.id=q.evento and e.titular=q.titular and e.tipo=q.tipo
      join privado.nexo_fase8_push_cuentas c on c.titular=q.titular and c.activo and e.tipo=any(c.tipos_eventos)
      join privado.nexo_v1_cuentas v on v.auth_id=c.titular
      join public.usuarios u on u.chat_id=v.usuario and u.activo
      join privado.nexo_fase8_push_dispositivos d on (d.titular,d.id)=(q.titular,q.dispositivo)
      where d.endpoint is not null and q.creado>=d.activado and q.creado>now()-interval '24 hours'
        and not q.terminado and q.intentos<3 and q.siguiente<=now()
        and not privado.nexo_push_silencio(c.zona,c.silencio_desde,c.silencio_hasta,now())
        and (e.tipo='cuenta' or exists (
          select from privado.nexo_push_favoritos f where f.titular=e.titular and f.tipo=e.tipo
            and f.ruta=e.detalle->>'ruta' and f.equipo=e.detalle->>'equipo'))
      order by q.siguiente,q.llave for update of q skip locked limit 5
    ), tomadas as (
      update privado.nexo_fase8_push_cola q set despacho=despacho_id,intentos=q.intentos+1,siguiente=now()+interval '3 minutes'
      from reserva r where (q.titular,q.dispositivo,q.llave)=(r.titular,r.dispositivo,r.llave) returning q.*
    )
    select coalesce(jsonb_agg(jsonb_build_object('despacho',q.despacho,'dispositivo',q.dispositivo,
      'llave',q.llave,'tipo',q.tipo,'aviso',q.evento,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth)),'[]'::jsonb)
    into respuesta from tomadas q join privado.nexo_fase8_push_dispositivos d on (d.titular,d.id)=(q.titular,q.dispositivo);
    return respuesta;
  end if;
  raise exception 'Operación inválida.' using errcode='22023';
end $$;

revoke execute on function public.nexo_fase8_push_eventos_usuario(text,jsonb,text),public.nexo_fase8_push_eventos_job(text,jsonb,text)
  from public,anon,authenticated;
grant execute on function public.nexo_fase8_push_eventos_usuario(text,jsonb,text),public.nexo_fase8_push_eventos_job(text,jsonb,text)
  to service_role;
notify pgrst,'reload schema';
commit;
