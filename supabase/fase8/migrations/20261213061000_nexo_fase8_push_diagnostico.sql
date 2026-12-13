begin;

alter table privado.nexo_fase8_push_cola
  add column programado_en timestamptz,
  add column intento_en timestamptz,
  add column resultado text check (resultado in ('enviado','expirado','reintentar','descartar')),
  add column proveedor_http smallint check (proveedor_http between 100 and 599);

create function public.nexo_fase8_push_diagnostico(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  dispositivo_id uuid := (p_datos->>'id')::uuid;
  dispositivo privado.nexo_fase8_push_dispositivos;
  cuenta privado.nexo_fase8_push_cuentas;
  prueba privado.nexo_fase8_push_cola;
  prueba_id uuid;
  demora integer := (p_datos->>'demora')::integer;
  fecha timestamptz;
  coincide boolean;
  silencio boolean;
begin
  select * into cuenta from privado.nexo_fase8_push_cuentas where titular=actor and activo for update;
  if not found then raise exception 'Push no autorizado.' using errcode='42501'; end if;
  select * into dispositivo from privado.nexo_fase8_push_dispositivos
    where (titular,id)=(actor,dispositivo_id);
  coincide := coalesce(p_datos->>'huella' = encode(extensions.digest(
    dispositivo.endpoint||chr(10)||dispositivo.p256dh||chr(10)||dispositivo.auth,'sha256'),'hex'),false);
  silencio := privado.nexo_push_silencio(cuenta.zona,cuenta.silencio_desde,cuenta.silencio_hasta,now());
  if p_accion='estado' then
    select * into prueba from privado.nexo_fase8_push_cola q
      where (q.titular,q.dispositivo)=(actor,dispositivo_id) and q.tipo='prueba'
      order by q.creado desc limit 1;
    return jsonb_build_object('suscrito',dispositivo.endpoint is not null,'coincide',coincide,
      'suscrito_en',dispositivo.activado,'silencio',silencio,
      'prueba',case when prueba.llave is not null then jsonb_build_object(
        'id',split_part(prueba.llave,':',2),
        'creada',prueba.creado,'programada',coalesce(prueba.programado_en,prueba.creado+interval '15 seconds'),
        'intento',coalesce(prueba.intento_en,case when prueba.intentos>0 then prueba.siguiente-interval '3 minutes' end),
        'siguiente',case when not prueba.terminado then prueba.siguiente end,
        'intentos',prueba.intentos,'http',prueba.proveedor_http,
        'estado',case
          when prueba.resultado='enviado' and prueba.proveedor_http between 200 and 299 then 'aceptada'
          when prueba.resultado='expirado' then 'expirada'
          when prueba.terminado and prueba.resultado is null then 'procesada_sin_respuesta'
          when prueba.terminado then 'fallida'
          when prueba.creado<dispositivo.activado then 'suscripcion_cambio'
          when dispositivo.endpoint is null then 'sin_suscripcion'
          when prueba.creado<=now()-interval '10 minutes' then 'vencida'
          when prueba.resultado='reintentar' then 'reintento'
          when prueba.despacho is not null then 'procesando'
          when silencio and prueba.siguiente<=now() then 'silencio'
          else 'programada' end) end);
  elsif p_accion='programar' then
    if demora is null or demora not in (0,30) then raise exception 'Demora inválida.' using errcode='22023'; end if;
    if not coincide then return '{"sin_suscripcion":true}'::jsonb; end if;
    if silencio then return '{"silencio":true}'::jsonb; end if;
    if cuenta.prueba_programada>now()-interval '2 minutes' then return '{"limite":true}'::jsonb; end if;
    fecha := now()+make_interval(secs=>demora);
    prueba_id := gen_random_uuid();
    update privado.nexo_fase8_push_cuentas set prueba_programada=now() where titular=actor;
    insert into privado.nexo_fase8_push_cola(titular,dispositivo,llave,tipo,siguiente,programado_en)
      values(actor,dispositivo_id,'prueba:'||prueba_id::text,'prueba',fecha,fecha);
    return jsonb_build_object('id',prueba_id,'programada',fecha);
  end if;
  raise exception 'Operación inválida.' using errcode='22023';
end $$;

create or replace function public.nexo_fase8_push_job(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  resultado jsonb;
  lote uuid := gen_random_uuid();
  recibido uuid := (p_datos->>'despacho')::uuid;
  entrega privado.nexo_fase8_push_cola;
  http_status integer := (p_datos->>'http')::integer;
  prueba_id uuid := (p_datos->>'prueba')::uuid;
begin
  if not coalesce((select activo and respaldo_sha=p_respaldo from privado.nexo_v1_control where unico),false) then
    raise exception 'Entrega no autorizada.' using errcode='42501';
  end if;
  if p_accion in ('lote','prueba') then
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
    end if;
    with reserva as (
      select q.titular,q.dispositivo,q.llave
      from privado.nexo_fase8_push_cola q
        join privado.nexo_fase8_push_cuentas c on c.titular=q.titular and c.activo
        join privado.nexo_fase8_push_dispositivos d on d.titular=q.titular and d.id=q.dispositivo
      where d.endpoint is not null and q.creado>=d.activado and q.creado>now()-interval '24 hours'
        and (q.tipo<>'prueba' or q.creado>now()-interval '10 minutes')
        and (p_accion='lote' or (q.tipo='prueba' and q.llave='prueba:'||prueba_id::text))
        and not q.terminado and q.intentos<3 and q.siguiente<=now()
        and (q.tipo='prueba' or (q.tipo=any(c.tipos) and exists (
            select from privado.social_avisos a where a.id=q.aviso and a.leido is null and privado.social_aviso_visible(a))))
        and not privado.nexo_push_silencio(c.zona,c.silencio_desde,c.silencio_hasta,now())
      order by q.siguiente,q.llave for update of q skip locked limit 15
    ), tomadas as (
      update privado.nexo_fase8_push_cola q set despacho=lote,intentos=q.intentos+1,siguiente=now()+interval '3 minutes',
        intento_en=now(),resultado=null,proveedor_http=null
      from reserva r where (q.titular,q.dispositivo,q.llave)=(r.titular,r.dispositivo,r.llave) returning q.*
    )
    select coalesce(jsonb_agg(jsonb_build_object('despacho',q.despacho,'dispositivo',q.dispositivo,
      'llave',q.llave,'tipo',q.tipo,'aviso',q.aviso,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth)),'[]'::jsonb)
    into resultado from tomadas q join privado.nexo_fase8_push_dispositivos d on (d.titular,d.id)=(q.titular,q.dispositivo);
    return resultado;
  elsif p_accion='confirma' and p_datos->>'estado' in ('enviado','expirado','reintentar','descartar') then
    update privado.nexo_fase8_push_cola set terminado=(p_datos->>'estado'<>'reintentar' or intentos>=3),despacho=null,
      resultado=p_datos->>'estado',proveedor_http=http_status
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

revoke execute on function public.nexo_fase8_push_diagnostico(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_fase8_push_diagnostico(text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
