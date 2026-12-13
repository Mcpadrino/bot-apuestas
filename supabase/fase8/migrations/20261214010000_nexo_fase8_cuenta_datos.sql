begin;

create table privado.nexo_beta_bajas (
  titular uuid primary key references privado.nexo_beta_invitados(auth_id),
  solicitada timestamptz not null default now()
);
alter table privado.nexo_beta_bajas enable row level security;
revoke all on privado.nexo_beta_bajas from public,anon,authenticated,service_role;

create function public.nexo_beta_cuenta_datos(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  titular_v uuid;
  invitado privado.nexo_beta_invitados;
  parte text := p_datos->>'parte';
  cursor_v uuid := nullif(p_datos->>'cursor','')::uuid;
  consulta text;
  resultado jsonb;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if p_accion='bajas' then
    titular_v:=privado.social_actor(p_datos,p_respaldo);
    if not exists(select from privado.nexo_beta_invitadores where auth_id=titular_v and activo) then return null; end if;
    return (select coalesce(jsonb_agg(jsonb_build_object('id',b.titular,'solicitada',b.solicitada) order by b.solicitada),'[]'::jsonb)
      from privado.nexo_beta_bajas b);
  end if;
  select s.auth_id into titular_v from privado.nexo_beta_sesiones s
    join privado.nexo_beta_invitados g on g.auth_id=s.auth_id and g.suspendida is null
    join auth.users a on a.id=s.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
    where s.hash=encode(extensions.digest(p_datos->>'token','sha256'),'hex') and s.vence>now()
      and not exists(select from privado.nexo_v1_cuentas v where v.auth_id=s.auth_id)
    for share of s;
  if not found then return null; end if;

  if p_accion in ('solicitar_baja','cancelar_baja') then
    if titular_v is distinct from (p_datos->>'verificado')::uuid then return null; end if;
    if p_accion='solicitar_baja' then
      insert into privado.nexo_beta_bajas(titular) values(titular_v) on conflict(titular) do nothing;
    else
      delete from privado.nexo_beta_bajas where titular=titular_v;
    end if;
  end if;
  if p_accion in ('estado','solicitar_baja','cancelar_baja') then
    return jsonb_build_object('solicitada',(select solicitada from privado.nexo_beta_bajas where titular=titular_v));
  end if;
  if p_accion<>'exportar' then return null; end if;

  if parte='cuenta' then
    select g.* into strict invitado from privado.nexo_beta_invitados g where g.auth_id=titular_v;
    return jsonb_build_object(
      'cuenta',jsonb_build_object('correo',(select email from auth.users where id=titular_v),'creada',invitado.creada,
        'perfil',invitado.perfil,'tema',invitado.tema,'equipo',invitado.equipo,'experiencia',invitado.experiencia,
        'privado',invitado.privado,'bienvenida',invitado.bienvenida),
      'perfil_social',(select to_jsonb(p)-'auth_id' from privado.social_perfiles p where auth_id=titular_v),
      'fotos',coalesce((select jsonb_object_agg(m.clase,encode(m.jpeg,'base64')) from privado.nexo_fase5_medios m
        where m.auth_id=titular_v and m.jpeg is not null),'{}'::jsonb),
      'notificaciones',(select jsonb_build_object('tipos',p.tipos,'zona',p.zona,
        'silencio_desde',p.silencio_desde,'silencio_hasta',p.silencio_hasta) from privado.nexo_fase8_push_cuentas p where p.titular=titular_v),
      'baja',(select solicitada from privado.nexo_beta_bajas where titular=titular_v));
  end if;

  -- Only literal queries below are executed. Bind the actor from the session and the UUID cursor.
  consulta := case parte
    when 'bitacora' then
      'select id k,to_jsonb(b)-''titular'' item from privado.nexo_fase8_bitacora b where titular=$1'
    when 'publicaciones' then
      'select id k,to_jsonb(p)-''autor''-''foto''||jsonb_build_object(''foto_jpeg'',encode(foto,''base64'')) item from privado.nexo_fase5_publicaciones p where autor=$1'
    when 'comentarios' then
      'select id k,to_jsonb(c)-''autor'' item from privado.nexo_fase5_comentarios c where autor=$1'
    when 'historias' then
      'select id k,to_jsonb(h)-''autor'' item from privado.nexo_fase8_historias h where autor=$1'
    when 'reacciones' then
      'select publicacion k,jsonb_build_object(''publicacion'',publicacion,''activa'',activa) item from privado.nexo_fase8_reacciones where autor=$1'
    when 'guardados' then
      'select publicacion k,jsonb_build_object(''publicacion'',publicacion) item from privado.social_guardados where usuario=$1'
    when 'seguidos' then
      'select p.id k,jsonb_build_object(''perfil'',p.id,''estado'',s.estado,''actualizado'',s.actualizado) item from privado.social_seguimientos s join privado.social_perfiles p on p.auth_id=s.seguido where s.seguidor=$1'
    when 'seguidores' then
      'select p.id k,jsonb_build_object(''perfil'',p.id,''estado'',s.estado,''actualizado'',s.actualizado) item from privado.social_seguimientos s join privado.social_perfiles p on p.auth_id=s.seguidor where s.seguido=$1'
    when 'bloqueos' then
      'select p.id k,jsonb_build_object(''perfil'',p.id,''activo'',b.activo) item from privado.social_bloqueos b join privado.social_perfiles p on p.auth_id=b.bloqueado where b.autor=$1'
    when 'reportes_enviados' then
      'select id k,to_jsonb(r)-''autor'' item from privado.social_reportes r where autor=$1'
    when 'avisos' then
      'select id k,jsonb_build_object(''id'',id,''tipo'',tipo,''creado'',creado,''leido'',leido) item from privado.social_avisos where destino=$1'
    when 'dispositivos' then
      'select id k,jsonb_build_object(''id'',id,''nombre'',nombre) item from privado.nexo_fase8_push_dispositivos where titular=$1'
  end;
  if consulta is null then raise exception 'Sección inválida.' using errcode='22023'; end if;

  execute 'with pagina as (select * from ('||consulta||') p where ($2 is null or k>$2) order by k limit 9),
    visibles as (select * from pagina order by k limit 8)
    select jsonb_build_object(''lista'',coalesce((select jsonb_agg(item order by k) from visibles),''[]''::jsonb),
      ''siguiente'',case when (select count(*) from pagina)>8 then (select k from visibles order by k desc limit 1) end)'
    into resultado using titular_v,cursor_v;
  return resultado;
end $$;
revoke execute on function public.nexo_beta_cuenta_datos(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_beta_cuenta_datos(text,jsonb,text) to service_role;

notify pgrst,'reload schema';
commit;
