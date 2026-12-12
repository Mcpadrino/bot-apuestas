begin;

alter table privado.nexo_fase5_permisos
  drop constraint nexo_fase5_permisos_capacidad_check,
  add constraint nexo_fase5_permisos_capacidad_check check (capacidad in (
    'perfil_texto','tema','fav','avatar','portada','bandeja_leer','bandeja_leer_todo',
    'publicar_permanente','editar_publicacion','archivar_publicacion','comentar','archivar_comentario',
    'social_perfil','social_seguir','social_solicitudes','social_guardar','social_bloquear','social_reportar','social_moderar'
  ));

create table privado.social_perfiles (
  auth_id uuid primary key references privado.nexo_v1_cuentas(auth_id),
  id uuid unique not null default gen_random_uuid(),
  alias text unique not null check (alias ~ '^[a-z0-9_]{3,24}$'),
  privado boolean not null default true,
  descubrible boolean not null default false
);
create index social_perfiles_busqueda on privado.social_perfiles (alias text_pattern_ops) where descubrible;

create table privado.social_seguimientos (
  seguidor uuid references privado.social_perfiles(auth_id),
  seguido uuid references privado.social_perfiles(auth_id),
  estado text not null check (estado in ('pendiente','aceptado','retirado')),
  evento uuid unique not null default gen_random_uuid(),
  actualizado timestamptz not null default now(),
  primary key (seguidor,seguido),
  check (seguidor <> seguido)
);
create index social_seguimientos_recibidos on privado.social_seguimientos (seguido,estado,seguidor);
create index social_seguimientos_frecuencia on privado.social_seguimientos (seguidor, actualizado desc);

create table privado.social_bloqueos (
  autor uuid references privado.social_perfiles(auth_id),
  bloqueado uuid references privado.social_perfiles(auth_id),
  activo boolean not null,
  primary key (autor,bloqueado),
  check (autor <> bloqueado)
);
create table privado.social_guardados (
  usuario uuid references privado.social_perfiles(auth_id),
  publicacion uuid references privado.nexo_fase5_publicaciones(id),
  primary key (usuario,publicacion)
);
create table privado.social_reportes (
  id uuid primary key default gen_random_uuid(),
  autor uuid not null references privado.social_perfiles(auth_id),
  tipo text not null check (tipo in ('perfil','publicacion','comentario')),
  objetivo uuid not null,
  motivo text not null check (motivo in ('acoso','spam','contenido','otro')),
  detalle text not null default '' check (char_length(detalle) <= 500),
  estado text not null default 'pendiente' check (estado in ('pendiente','descartado','ocultado','restaurado')),
  creado timestamptz not null default now(),
  unique (autor,tipo,objetivo)
);
create index social_reportes_cola on privado.social_reportes (estado,creado,id);
create index social_reportes_frecuencia on privado.social_reportes (autor,creado desc);
create table privado.social_moderacion (
  id uuid primary key default gen_random_uuid(),
  reporte uuid not null references privado.social_reportes(id),
  moderador uuid not null references privado.nexo_v1_cuentas(auth_id),
  decision text not null check (decision in ('descartado','ocultado','restaurado')),
  creado timestamptz not null default now()
);
create table privado.social_ocultos (
  tipo text check (tipo in ('perfil','publicacion','comentario')),
  objetivo uuid,
  primary key (tipo,objetivo)
);
create table privado.social_avisos (
  id uuid primary key default gen_random_uuid(),
  destino uuid not null references privado.social_perfiles(auth_id),
  origen uuid not null references privado.social_perfiles(auth_id),
  tipo text not null check (tipo in ('seguidor','solicitud','seguimiento_aceptado','comentario','respuesta')),
  evento uuid not null,
  creado timestamptz not null default now(),
  leido timestamptz,
  unique (destino,tipo,evento)
);
create index social_avisos_bandeja on privado.social_avisos (destino,creado desc,id desc);

alter table privado.social_perfiles enable row level security;
alter table privado.social_seguimientos enable row level security;
alter table privado.social_bloqueos enable row level security;
alter table privado.social_guardados enable row level security;
alter table privado.social_reportes enable row level security;
alter table privado.social_moderacion enable row level security;
alter table privado.social_ocultos enable row level security;
alter table privado.social_avisos enable row level security;
revoke all on privado.social_perfiles,privado.social_seguimientos,privado.social_bloqueos,privado.social_guardados,
  privado.social_reportes,privado.social_moderacion,privado.social_ocultos,privado.social_avisos
  from public,anon,authenticated,service_role;

create function privado.social_actor(datos jsonb, respaldo text)
returns uuid language plpgsql set search_path = '' as $$
declare actor uuid;
begin
  perform public.nexo_fase5_personal('leer',datos,respaldo);
  select auth_id into strict actor from privado.nexo_v1_sesiones
    where token_hash=encode(extensions.digest(datos->>'token','sha256'),'hex');
  return actor;
end $$;

create function privado.social_permiso(actor uuid, permiso text)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from privado.nexo_fase5_permisos where auth_id=actor and capacidad=permiso and activo for no key update;
  if not found then raise exception 'Acción no autorizada.' using errcode='42501'; end if;
end $$;

create function privado.social_separados(actor uuid, otro uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (select from privado.social_bloqueos b where activo
    and ((autor=actor and bloqueado=otro) or (autor=otro and bloqueado=actor)))
$$;

create function privado.social_seguidor(actor uuid, otro uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (select from privado.social_seguimientos where seguidor=actor and seguido=otro and estado='aceptado')
$$;

create view privado.social_identidades as
  select p.auth_id,p.id,p.alias,p.privado,p.descubrible,
         coalesce(nullif(s.perfil->>'nombre',''),nullif(u.nombre,''),p.alias) nombre,
         coalesce(s.perfil->>'bio',u.perfil->>'bio','') bio
    from privado.social_perfiles p
    join privado.nexo_v1_cuentas c on c.auth_id=p.auth_id
    join auth.users a on a.id=p.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
    join public.usuarios u on u.chat_id=c.usuario and u.activo
    left join privado.nexo_fase5_personal s on s.auth_id=p.auth_id
   where not exists (select from privado.social_ocultos h where h.tipo='perfil' and h.objetivo=p.id);
revoke all on privado.social_identidades from public,anon,authenticated,service_role;

create function privado.social_contenido_perfil(actor uuid, otro uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (select from privado.social_identidades i where i.auth_id=otro
    and not privado.social_separados(actor,otro)
    and (actor=otro or not i.privado or privado.social_seguidor(actor,otro)))
$$;

create function privado.social_visible(actor uuid, p privado.nexo_fase5_publicaciones)
returns boolean language sql stable set search_path = '' as $$
  select p.archivada is null
    and not exists (select from privado.social_ocultos h where h.tipo='publicacion' and h.objetivo=p.id)
    and case when p.autor=actor then
      not exists (select from privado.social_perfiles i join privado.social_ocultos h on h.tipo='perfil' and h.objetivo=i.id where i.auth_id=actor)
    else p.visibilidad='comunidad' and privado.social_contenido_perfil(actor,p.autor) end
$$;

create function privado.social_comentario_visible(actor uuid, m privado.nexo_fase5_comentarios)
returns boolean language sql stable set search_path = '' as $$
  select m.archivada is null
    and (m.autor=actor or exists (select from privado.social_identidades i where i.auth_id=m.autor))
    and not privado.social_separados(actor,m.autor)
    and not exists (select from privado.social_ocultos h where h.tipo='comentario' and h.objetivo=m.id)
$$;

create function privado.social_fecha(fecha timestamptz)
returns text language sql stable set search_path = '' as $$
  select to_char(fecha at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
$$;

create function privado.social_autor_objetivo(tipo text, id uuid)
returns uuid language sql stable set search_path = '' as $$
  select case tipo
    when 'perfil' then (select p.auth_id from privado.social_perfiles p where p.id=$2)
    when 'publicacion' then (select p.autor from privado.nexo_fase5_publicaciones p where p.id=$2)
    when 'comentario' then (select m.autor from privado.nexo_fase5_comentarios m where m.id=$2)
  end
$$;

create function privado.social_avisa(destino uuid, origen uuid, tipo text, evento uuid)
returns void language sql set search_path = '' as $$
  insert into privado.social_avisos(destino,origen,tipo,evento)
    select destino,origen,tipo,evento
     where destino<>origen and not privado.social_separados(destino,origen)
       and exists (select from privado.social_identidades where auth_id=destino)
       and exists (select from privado.social_identidades where auth_id=origen)
    on conflict do nothing
$$;

revoke execute on function privado.social_actor(jsonb,text),privado.social_permiso(uuid,text),
  privado.social_separados(uuid,uuid),privado.social_seguidor(uuid,uuid),privado.social_contenido_perfil(uuid,uuid),
  privado.social_visible(uuid,privado.nexo_fase5_publicaciones),privado.social_comentario_visible(uuid,privado.nexo_fase5_comentarios),
  privado.social_fecha(timestamptz),privado.social_autor_objetivo(text,uuid),privado.social_avisa(uuid,uuid,text,uuid)
  from public,anon,authenticated,service_role;

create function public.nexo_fase5_social(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  accion alias for $1;
  datos alias for $2;
  respaldo alias for $3;
  actor uuid := privado.social_actor(datos,respaldo);
  v_objetivo uuid := nullif(datos->>'id','')::uuid;
  otro uuid;
  perfil privado.social_identidades%rowtype;
  evento uuid;
  v_estado text;
  modo text := datos->>'modo';
  v_tipo text := datos->>'tipo';
  consulta text := coalesce(datos->>'consulta','');
  despues text := coalesce(datos->>'despues','');
  permiso text;
  reporte privado.social_reportes%rowtype;
  visible boolean;
  permisos jsonb;
begin
  if accion = 'imagen_historica' then
    return (select to_jsonb(p.imagen) from public.publicaciones p
      join privado.nexo_v1_cuentas c on c.usuario=p.usuario and c.auth_id=actor
      where p.id=(datos->>'id_historico')::bigint and p.activa and p.expira>now());
  end if;

  if accion = 'social_perfil_leer' then
    select i.* into perfil from privado.social_identidades i
      where (v_objetivo is null and i.auth_id=actor or i.id=v_objetivo)
        and not privado.social_separados(actor,i.auth_id);
    select coalesce(jsonb_agg(capacidad),'[]'::jsonb) into permisos
      from privado.nexo_fase5_permisos where auth_id=actor and activo and capacidad like 'social\_%';
    if perfil.id is null then
      if v_objetivo is not null or exists (select from privado.social_perfiles where auth_id=actor) then return null; end if;
      return jsonb_build_object('mio',true,'perfil',null,'permisos',permisos);
    end if;
    visible := privado.social_contenido_perfil(actor,perfil.auth_id);
    return jsonb_build_object('mio',perfil.auth_id=actor,'permisos',permisos,'perfil',jsonb_build_object(
      'id',perfil.id,'alias',perfil.alias,'nombre',perfil.nombre,'privado',perfil.privado,
      'bio',case when visible then perfil.bio end,'puede_ver',visible,
      'seguidores',case when visible then (select count(*) from privado.social_seguimientos s
        join privado.social_identidades i on i.auth_id=s.seguidor
        where s.seguido=perfil.auth_id and s.estado='aceptado' and not privado.social_separados(actor,i.auth_id)) end,
      'seguidos',case when visible then (select count(*) from privado.social_seguimientos s
        join privado.social_identidades i on i.auth_id=s.seguido
        where s.seguidor=perfil.auth_id and s.estado='aceptado' and not privado.social_separados(actor,i.auth_id)) end,
      'descubrible',case when perfil.auth_id=actor then perfil.descubrible end,
      'seguimiento',(select s.estado from privado.social_seguimientos s where s.seguidor=actor and s.seguido=perfil.auth_id)
    ));
  end if;

  if accion = 'social_personas' then
    if modo not in ('buscar','seguidores','seguidos','solicitudes','bloqueados') or modo is null
       or (modo='buscar' and consulta !~ '^[a-z0-9_]{2,24}$')
       or (despues<>'' and despues !~ '^[a-z0-9_]{3,24}$') then
      raise exception 'Filtro inválido.' using errcode='22023';
    end if;
    if not exists (select from privado.social_identidades where auth_id=actor) then return '{"lista":[],"siguiente":null}'::jsonb; end if;
    return (with pagina as (
      select i.id,i.alias,i.nombre,i.privado
        from privado.social_identidades i
       where i.auth_id<>actor and i.alias>despues and (
         (modo='bloqueados' and exists (select from privado.social_bloqueos b where b.autor=actor and b.bloqueado=i.auth_id and b.activo))
         or (not privado.social_separados(actor,i.auth_id) and case modo
           when 'buscar' then i.descubrible and i.alias like replace(consulta,'_','\_') || '%'
           when 'seguidores' then privado.social_seguidor(i.auth_id,actor)
           when 'seguidos' then privado.social_seguidor(actor,i.auth_id)
           when 'solicitudes' then exists (select from privado.social_seguimientos s where s.seguidor=i.auth_id and s.seguido=actor and s.estado='pendiente')
           else false end)
       ) order by i.alias limit 31
    ), pagina_visible as (select * from pagina order by alias limit 30)
    select jsonb_build_object('lista',coalesce((select jsonb_agg(to_jsonb(p) order by p.alias) from pagina_visible p),'[]'::jsonb),
      'siguiente',case when (select count(*) from pagina)>30 then (select max(alias) from pagina_visible) end));
  end if;

  permiso := case accion when 'social_perfil_guardar' then 'social_perfil'
    when 'social_seguimiento' then 'social_seguir' when 'social_responder' then 'social_solicitudes'
    when 'social_bloqueo' then 'social_bloquear' when 'social_guardado' then 'social_guardar'
    when 'social_reporte' then 'social_reportar' when 'social_moderacion' then 'social_moderar'
    when 'social_moderar' then 'social_moderar' end;
  if permiso is null then raise exception 'Acción inválida.' using errcode='22023'; end if;
  perform privado.social_permiso(actor,permiso);

  if accion = 'social_perfil_guardar' then
    if consulta !~ '^[a-z0-9_]{3,24}$' or jsonb_typeof(datos->'privado') is distinct from 'boolean'
       or jsonb_typeof(datos->'descubrible') is distinct from 'boolean' then
      raise exception 'Perfil inválido.' using errcode='22023';
    end if;
    if exists (select from privado.social_perfiles p join privado.social_ocultos h on h.tipo='perfil' and h.objetivo=p.id
                where p.auth_id=actor) then raise exception 'Perfil no disponible.' using errcode='42501'; end if;
    begin
      insert into privado.social_perfiles (auth_id,alias,privado,descubrible)
        values (actor,consulta,(datos->>'privado')::boolean,(datos->>'descubrible')::boolean)
      on conflict(auth_id) do update set alias=excluded.alias,privado=excluded.privado,descubrible=excluded.descubrible;
    exception when unique_violation then
      return '{"conflicto":true}'::jsonb;
    end;
    return '{"ok":true}'::jsonb;
  end if;

  if accion = 'social_moderacion' then
    if modo not in ('pendiente','resuelto') or modo is null then raise exception 'Filtro inválido.' using errcode='22023'; end if;
    return (select jsonb_build_object('lista',coalesce(jsonb_agg(to_jsonb(q) order by q.creado desc,q.id desc),'[]'::jsonb))
      from (select r.id,r.tipo,r.motivo,r.detalle,r.estado,r.creado,
         case r.tipo
           when 'perfil' then (select alias from privado.social_perfiles p where p.id=r.objetivo)
           when 'publicacion' then (select left(texto,300) from privado.nexo_fase5_publicaciones p where p.id=r.objetivo)
           when 'comentario' then (select left(texto,300) from privado.nexo_fase5_comentarios c where c.id=r.objetivo) end muestra,
         exists (select from privado.social_ocultos h where h.tipo=r.tipo and h.objetivo=r.objetivo) oculto
        from privado.social_reportes r where (r.estado='pendiente')=(modo='pendiente') and r.autor<>actor
          and privado.social_autor_objetivo(r.tipo,r.objetivo) is distinct from actor
        order by r.creado desc,r.id desc limit 50) q);
  end if;
  if accion = 'social_moderar' then
    if modo not in ('descartado','ocultado','restaurado') or modo is null then raise exception 'Decisión inválida.' using errcode='22023'; end if;
    select r.* into reporte from privado.social_reportes r where r.id=v_objetivo for update;
    if not found or reporte.autor=actor or privado.social_autor_objetivo(reporte.tipo,reporte.objetivo)=actor then
      return '{"conflicto":true}'::jsonb;
    end if;
    perform pg_advisory_xact_lock(hashtextextended(reporte.tipo || ':' || reporte.objetivo::text,0));
    if (reporte.estado<>'pendiente' and modo<>'restaurado')
       or (modo='restaurado' and not exists (select from privado.social_ocultos h where h.tipo=reporte.tipo and h.objetivo=reporte.objetivo)) then
      return '{"conflicto":true}'::jsonb;
    end if;
    if modo='ocultado' then insert into privado.social_ocultos values (reporte.tipo,reporte.objetivo) on conflict do nothing;
    elsif modo='restaurado' then delete from privado.social_ocultos h where h.tipo=reporte.tipo and h.objetivo=reporte.objetivo;
    end if;
    update privado.social_reportes set estado=modo where id=v_objetivo;
    insert into privado.social_moderacion (reporte,moderador,decision) values (v_objetivo,actor,modo);
    return '{"ok":true}'::jsonb;
  end if;

  if not exists (select from privado.social_identidades where auth_id=actor) then
    raise exception 'Activa tu perfil social primero.' using errcode='42501';
  end if;
  if accion = 'social_guardado' then
    if modo='quitar' then delete from privado.social_guardados where usuario=actor and publicacion=v_objetivo;
    elsif modo='guardar' then
      insert into privado.social_guardados(usuario,publicacion)
        select actor,p.id from privado.nexo_fase5_publicaciones p where p.id=v_objetivo and privado.social_visible(actor,p)
      on conflict do nothing;
      if not exists (select from privado.nexo_fase5_publicaciones p where p.id=v_objetivo and privado.social_visible(actor,p)) then
        raise exception 'Publicación no disponible.' using errcode='42501';
      end if;
    else raise exception 'Acción inválida.' using errcode='22023'; end if;
    return '{"ok":true}'::jsonb;
  end if;
  if accion = 'social_reporte' then
    if v_tipo not in ('perfil','publicacion','comentario') or v_tipo is null or v_objetivo is null
       or coalesce(datos->>'motivo','') not in ('acoso','spam','contenido','otro')
       or char_length(coalesce(datos->>'detalle',''))>500 then
      raise exception 'Reporte inválido.' using errcode='22023';
    end if;
    if v_tipo='perfil' then
      select i.auth_id into otro from privado.social_identidades i where i.id=v_objetivo and not privado.social_separados(actor,i.auth_id);
    elsif v_tipo='publicacion' then
      select p.autor into otro from privado.nexo_fase5_publicaciones p where p.id=v_objetivo and privado.social_visible(actor,p);
    else
      select c.autor into otro from privado.nexo_fase5_comentarios c join privado.nexo_fase5_publicaciones p on p.id=c.publicacion
        where c.id=v_objetivo and privado.social_visible(actor,p) and privado.social_comentario_visible(actor,c)
          and (c.padre is null or exists (select from privado.nexo_fase5_comentarios r where r.id=c.padre and privado.social_comentario_visible(actor,r)));
    end if;
    if otro is null or otro=actor then raise exception 'Contenido no disponible.' using errcode='42501'; end if;
    if exists (select from privado.social_reportes r where r.autor=actor and r.tipo=v_tipo and r.objetivo=v_objetivo) then return '{"ok":true}'::jsonb; end if;
    if (select count(*) from (select 1 from privado.social_reportes where autor=actor and creado>now()-interval '1 day' limit 10) r)=10 then
      return '{"limite":true}'::jsonb;
    end if;
    insert into privado.social_reportes(autor,tipo,objetivo,motivo,detalle)
      values(actor,v_tipo,v_objetivo,datos->>'motivo',coalesce(datos->>'detalle','')) on conflict do nothing;
    return '{"ok":true}'::jsonb;
  end if;

  select p.auth_id into otro from privado.social_perfiles p where p.id=v_objetivo;
  if otro is null or otro=actor then raise exception 'Perfil no disponible.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(actor,otro)::text || ':' || greatest(actor,otro)::text,1));
  if accion = 'social_bloqueo' then
    if modo not in ('bloquear','desbloquear') or modo is null then raise exception 'Acción inválida.' using errcode='22023'; end if;
    if modo='bloquear' and not exists (select from privado.social_identidades where auth_id=otro) then
      raise exception 'Perfil no disponible.' using errcode='42501';
    end if;
    insert into privado.social_bloqueos(autor,bloqueado,activo) values(actor,otro,modo='bloquear')
      on conflict(autor,bloqueado) do update set activo=excluded.activo;
    if modo='bloquear' then
      update privado.social_seguimientos s set estado='retirado',actualizado=now()
        where (s.seguidor=actor and s.seguido=otro or s.seguidor=otro and s.seguido=actor) and s.estado<>'retirado';
    end if;
    return '{"ok":true}'::jsonb;
  end if;
  if privado.social_separados(actor,otro) or not exists (select from privado.social_identidades where auth_id=otro) then
    raise exception 'Perfil no disponible.' using errcode='42501';
  end if;
  if accion='social_responder' then
    if modo not in ('aceptar','rechazar') or modo is null then raise exception 'Acción inválida.' using errcode='22023'; end if;
    update privado.social_seguimientos s set estado=case when modo='aceptar' then 'aceptado' else 'retirado' end,actualizado=now()
      where s.seguidor=otro and s.seguido=actor and s.estado='pendiente' returning s.evento into evento;
    if evento is null then return '{"conflicto":true}'::jsonb; end if;
    if modo='aceptar' then perform privado.social_avisa(otro,actor,'seguimiento_aceptado',evento); end if;
    return '{"ok":true}'::jsonb;
  end if;
  if modo='dejar' then
    update privado.social_seguimientos s set estado='retirado',actualizado=now()
      where s.seguidor=actor and s.seguido=otro and s.estado<>'retirado';
  elsif modo='seguir' then
    if exists (select from privado.social_seguimientos s where s.seguidor=actor and s.seguido=otro and s.estado<>'retirado') then
      return '{"ok":true}'::jsonb;
    end if;
    if (select count(*) from (select 1 from privado.social_seguimientos s
         where s.seguidor=actor and s.actualizado>now()-interval '1 minute' limit 20) r)=20 then return '{"limite":true}'::jsonb; end if;
    if exists (select from privado.social_seguimientos s where s.seguidor=actor and s.seguido=otro
         and s.estado='retirado' and s.actualizado>now()-interval '1 minute') then return '{"limite":true}'::jsonb; end if;
    select case when p.privado then 'pendiente' else 'aceptado' end into v_estado
      from privado.social_perfiles p where p.auth_id=otro for share;
    insert into privado.social_seguimientos(seguidor,seguido,estado) values(actor,otro,v_estado)
      on conflict(seguidor,seguido) do update set estado=excluded.estado,evento=excluded.evento,actualizado=now()
      returning social_seguimientos.evento into evento;
    perform privado.social_avisa(otro,actor,case when v_estado='pendiente' then 'solicitud' else 'seguidor' end,evento);
  else
    raise exception 'Acción inválida.' using errcode='22023';
  end if;
  return '{"ok":true}'::jsonb;
end $$;

alter function public.nexo_fase5_publicaciones(text,jsonb,text) set schema privado;
alter function public.nexo_fase5_comentarios(text,jsonb,text) set schema privado;
alter function public.nexo_fase5_avisos(text,jsonb,text) set schema privado;
revoke execute on function privado.nexo_fase5_publicaciones(text,jsonb,text),
  privado.nexo_fase5_comentarios(text,jsonb,text),privado.nexo_fase5_avisos(text,jsonb,text)
  from public,anon,authenticated,service_role;

create function privado.social_cursor(cursor jsonb, out fecha timestamptz, out id uuid)
returns record language plpgsql set search_path = '' as $$
begin
  if cursor is null then return; end if;
  if coalesce(cursor->>'id','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
     or coalesce(cursor->>'creada','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$' then
    raise exception 'Cursor inválido.' using errcode='22023';
  end if;
  fecha := (cursor->>'creada')::timestamptz;
  id := (cursor->>'id')::uuid;
end $$;
revoke execute on function privado.social_cursor(jsonb) from public,anon,authenticated,service_role;

create function public.nexo_fase5_publicaciones(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  modo text := coalesce(p_datos->>'modo','cronologico');
  v_perfil uuid := nullif(p_datos->>'perfil','')::uuid;
  ultimo record;
begin
  if p_accion <> 'publicaciones_nexo' then
    if not exists (select from privado.social_identidades where auth_id=actor) then
      raise exception 'Activa tu perfil social primero.' using errcode='42501';
    end if;
    return privado.nexo_fase5_publicaciones(p_accion,p_datos,p_respaldo);
  end if;
  if modo not in ('cronologico','seguidos','guardados','perfil') or (modo='perfil' and v_perfil is null) then
    raise exception 'Filtro inválido.' using errcode='22023';
  end if;
  select * into ultimo from privado.social_cursor(p_datos->'cursor');
  return (with pagina as (
    select p.id,p.texto,p.enlace,p.visibilidad,p.creada,p.version,p.autor=actor mio,
      coalesce(i.nombre,nullif(s.perfil->>'nombre',''),u.nombre) autor,i.id autor_id,
      g.publicacion is not null guardado
    from privado.nexo_fase5_publicaciones p
    join privado.nexo_v1_cuentas c on c.auth_id=p.autor
    join public.usuarios u on u.chat_id=c.usuario and u.activo
    left join privado.nexo_fase5_personal s on s.auth_id=p.autor
    left join privado.social_identidades i on i.auth_id=p.autor
    left join privado.social_guardados g on g.usuario=actor and g.publicacion=p.id
    where p.archivada is null and privado.social_visible(actor,p)
      and (ultimo.id is null or (p.creada,p.id)<(ultimo.fecha,ultimo.id))
      and case modo
        when 'seguidos' then privado.social_seguidor(actor,p.autor)
        when 'guardados' then g.publicacion is not null
        when 'perfil' then i.id=v_perfil
        else true end
    order by p.creada desc,p.id desc limit 21
  ), visibles as (select * from pagina order by creada desc,id desc limit 20)
  select jsonb_build_object(
    'lista',coalesce((select jsonb_agg(to_jsonb(v) order by v.creada desc,v.id desc) from visibles v),'[]'::jsonb),
    'siguiente', case when (select count(*) from pagina)>20 then
      (select jsonb_build_object('id',v.id,'creada',privado.social_fecha(v.creada)) from visibles v order by v.creada,v.id limit 1) end,
    'permisos',case when exists (select from privado.social_identidades i where i.auth_id=actor) then
      coalesce((select jsonb_agg(capacidad) from privado.nexo_fase5_permisos
        where auth_id=actor and activo and capacidad in ('publicar_permanente','editar_publicacion','archivar_publicacion','social_guardar','social_reportar')),'[]'::jsonb)
      else '[]'::jsonb end));
end $$;

create function public.nexo_fase5_comentarios(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  post uuid := (p_datos->>'publicacion')::uuid;
  v_padre uuid := (p_datos->>'padre')::uuid;
  id_comentario uuid := (p_datos->>'id')::uuid;
  autor_post uuid;
  autor_padre uuid;
  ultimo record;
  resultado jsonb;
begin
  select p.autor into autor_post from privado.nexo_fase5_publicaciones p
    where p.id=post and privado.social_visible(actor,p) for share;
  if not found then raise exception 'Hilo no disponible.' using errcode='42501'; end if;
  if v_padre is not null then
    select r.autor into autor_padre from privado.nexo_fase5_comentarios r
      where r.publicacion=post and r.id=v_padre and r.padre is null and privado.social_comentario_visible(actor,r) for share;
    if not found then raise exception 'Hilo no disponible.' using errcode='42501'; end if;
  end if;
  if p_accion='comentarios_nexo' then
    select * into ultimo from privado.social_cursor(p_datos->'cursor');
    return (with pagina as (
      select m.id,m.texto,m.creada,m.autor=actor mio,coalesce(i.nombre,'Tú') autor,i.id autor_id
      from privado.nexo_fase5_comentarios m left join privado.social_identidades i on i.auth_id=m.autor
      where m.publicacion=post and m.padre is not distinct from v_padre and m.archivada is null
        and privado.social_comentario_visible(actor,m)
        and (ultimo.id is null or (m.creada,m.id)>(ultimo.fecha,ultimo.id))
      order by m.creada,m.id limit 21
    ), visibles as (select * from pagina order by creada,id limit 20)
    select jsonb_build_object('lista',coalesce((select jsonb_agg(to_jsonb(v) order by v.creada,v.id) from visibles v),'[]'::jsonb),
      'siguiente',case when (select count(*) from pagina)>20 then
        (select jsonb_build_object('id',v.id,'creada',privado.social_fecha(v.creada)) from visibles v order by v.creada desc,v.id desc limit 1) end,
      'comentar',exists (select from privado.social_identidades i join privado.nexo_fase5_permisos a using(auth_id)
        where i.auth_id=actor and a.activo and a.capacidad='comentar'),
      'archivar',exists (select from privado.social_identidades i join privado.nexo_fase5_permisos a using(auth_id)
        where i.auth_id=actor and a.activo and a.capacidad='archivar_comentario'),
      'reportar',exists (select from privado.social_identidades i join privado.nexo_fase5_permisos a using(auth_id)
        where i.auth_id=actor and a.activo and a.capacidad='social_reportar')));
  end if;
  if not exists (select from privado.social_identidades where auth_id=actor) then raise exception 'Activa tu perfil social primero.' using errcode='42501'; end if;
  resultado := privado.nexo_fase5_comentarios(p_accion,p_datos,p_respaldo);
  if p_accion='comentar' and resultado ? 'id' then
    perform privado.social_avisa(autor_post,actor,case when autor_post=autor_padre then 'respuesta' else 'comentario' end,id_comentario);
    if autor_padre is not null and autor_padre<>autor_post then perform privado.social_avisa(autor_padre,actor,'respuesta',id_comentario); end if;
  end if;
  return resultado;
end $$;

create function privado.social_aviso_visible(a privado.social_avisos)
returns boolean language sql stable set search_path = '' as $$
  select not privado.social_separados(a.destino,a.origen)
    and exists (select from privado.social_identidades i where i.auth_id=a.origen)
    and case a.tipo
      when 'seguidor' then exists (select from privado.social_seguimientos s where s.evento=a.evento and s.estado='aceptado')
      when 'solicitud' then exists (select from privado.social_seguimientos s where s.evento=a.evento and s.estado='pendiente')
      when 'seguimiento_aceptado' then exists (select from privado.social_seguimientos s where s.evento=a.evento and s.estado='aceptado')
      else exists (
        select from privado.nexo_fase5_comentarios m join privado.nexo_fase5_publicaciones p on p.id=m.publicacion
        where m.id=a.evento and privado.social_visible(a.destino,p) and privado.social_comentario_visible(a.destino,m)
          and (m.padre is null or exists (select from privado.nexo_fase5_comentarios r where r.id=m.padre and privado.social_comentario_visible(a.destino,r)))
      ) end
$$;
revoke execute on function privado.social_aviso_visible(privado.social_avisos) from public,anon,authenticated,service_role;

create function public.nexo_fase5_avisos(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  aviso text := p_datos->>'id';
  historico jsonb;
  sociales bigint;
begin
  if p_accion='bandeja_leer' and aviso like 'social:%' then
    perform privado.social_permiso(actor,'bandeja_leer');
    update privado.social_avisos a set leido=now()
      where a.id=substring(aviso from 8)::uuid and a.destino=actor and a.leido is null and privado.social_aviso_visible(a);
    return '{"ok":true}'::jsonb;
  end if;
  historico := privado.nexo_fase5_avisos(p_accion,p_datos,p_respaldo);
  if p_accion='bandeja_leer_todo' then
    update privado.social_avisos a set leido=now()
      where a.destino=actor and a.leido is null and privado.social_aviso_visible(a);
  elsif p_accion in ('bandeja','bandeja_n') then
    select count(*) into sociales from privado.social_avisos a
      where a.destino=actor and a.leido is null and a.creado>now()-interval '30 days' and privado.social_aviso_visible(a);
    if p_accion='bandeja_n' then return jsonb_build_object('n',(historico->>'n')::bigint+sociales); end if;
    return historico || jsonb_build_object(
      'no_leidas',(historico->>'no_leidas')::bigint+sociales,
      'lista',(with registros as (
        select jsonb_build_object('id','social:'||a.id,'tipo','comunidad','social_tipo',a.tipo,'creado',a.creado,'leido',a.leido,
          'titulo',case a.tipo when 'seguidor' then 'Tienes un nuevo seguidor'
            when 'solicitud' then 'Tienes una solicitud de seguimiento'
            when 'seguimiento_aceptado' then 'Aceptaron tu solicitud de seguimiento'
            when 'respuesta' then 'Respondieron a tu comentario' else 'Comentaron tu publicación' end,
          'url',case when a.tipo in ('comentario','respuesta') then '#comunidad' else '#perfil' end) as aviso
        from privado.social_avisos a where a.destino=actor and privado.social_aviso_visible(a)
        order by a.creado desc,a.id desc limit 80
      ), total as (
        select r.aviso from registros r union all select value from jsonb_array_elements(historico->'lista')
      ), visibles as (
        select t.aviso as fila from total t order by (t.aviso->>'creado')::timestamptz desc,t.aviso->>'id' limit 80
      ) select coalesce(jsonb_agg(v.fila order by (v.fila->>'creado')::timestamptz desc,v.fila->>'id'),'[]'::jsonb) from visibles v));
  end if;
  return historico;
end $$;

revoke execute on function public.nexo_fase5_social(text,jsonb,text),public.nexo_fase5_publicaciones(text,jsonb,text),
  public.nexo_fase5_comentarios(text,jsonb,text),public.nexo_fase5_avisos(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_fase5_social(text,jsonb,text),public.nexo_fase5_publicaciones(text,jsonb,text),
  public.nexo_fase5_comentarios(text,jsonb,text),public.nexo_fase5_avisos(text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
