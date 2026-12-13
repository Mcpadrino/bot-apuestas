begin;

alter table privado.nexo_fase5_permisos
  add constraint nexo_fase5_permisos_identidad_fkey foreign key(auth_id) references auth.users(id) not valid;
alter table privado.nexo_fase5_permisos validate constraint nexo_fase5_permisos_identidad_fkey;
alter table privado.nexo_fase5_permisos drop constraint nexo_fase5_permisos_auth_id_fkey;
alter table privado.nexo_fase5_medios
  add constraint nexo_fase5_medios_identidad_fkey foreign key(auth_id) references auth.users(id) not valid;
alter table privado.nexo_fase5_medios validate constraint nexo_fase5_medios_identidad_fkey;
alter table privado.nexo_fase5_medios drop constraint nexo_fase5_medios_auth_id_fkey;
alter table privado.nexo_fase5_publicaciones
  add constraint nexo_fase5_publicaciones_identidad_fkey foreign key(autor) references auth.users(id) not valid;
alter table privado.nexo_fase5_publicaciones validate constraint nexo_fase5_publicaciones_identidad_fkey;
alter table privado.nexo_fase5_publicaciones drop constraint nexo_fase5_publicaciones_autor_fkey;
alter table privado.nexo_fase5_comentarios
  add constraint nexo_fase5_comentarios_identidad_fkey foreign key(autor) references auth.users(id) not valid;
alter table privado.nexo_fase5_comentarios validate constraint nexo_fase5_comentarios_identidad_fkey;
alter table privado.nexo_fase5_comentarios drop constraint nexo_fase5_comentarios_autor_fkey;
alter table privado.social_perfiles
  add constraint social_perfiles_identidad_fkey foreign key(auth_id) references auth.users(id) not valid;
alter table privado.social_perfiles validate constraint social_perfiles_identidad_fkey;
alter table privado.social_perfiles drop constraint social_perfiles_auth_id_fkey;
alter table privado.nexo_fase8_interaccion_permisos
  add constraint nexo_fase8_interaccion_permisos_identidad_fkey foreign key(titular) references auth.users(id) not valid;
alter table privado.nexo_fase8_interaccion_permisos validate constraint nexo_fase8_interaccion_permisos_identidad_fkey;
alter table privado.nexo_fase8_interaccion_permisos drop constraint nexo_fase8_interaccion_permisos_titular_fkey;
alter table privado.nexo_fase8_push_cuentas
  add constraint nexo_fase8_push_cuentas_identidad_fkey foreign key(titular) references auth.users(id) not valid;
alter table privado.nexo_fase8_push_cuentas validate constraint nexo_fase8_push_cuentas_identidad_fkey;
alter table privado.nexo_fase8_push_cuentas drop constraint nexo_fase8_push_cuentas_titular_fkey;
alter table privado.nexo_fase5_publicaciones add column foto bytea check(octet_length(foto)<=180000);

create table privado.nexo_beta_red_permisos (
  auth_id uuid primary key references privado.nexo_beta_invitados(auth_id),
  activo boolean not null default false
);
create table privado.nexo_beta_piloto_control (
  unico boolean primary key default true check(unico),
  altas_sociales boolean not null default false,
  altas_bitacora boolean not null default false,
  limite int not null default 5 check(limite between 3 and 5)
);
insert into privado.nexo_beta_piloto_control default values;
alter table privado.nexo_beta_red_permisos enable row level security;
alter table privado.nexo_beta_piloto_control enable row level security;
revoke all on privado.nexo_beta_red_permisos,privado.nexo_beta_piloto_control from public,anon,authenticated,service_role;

create function privado.nexo_piloto_alta() returns trigger language plpgsql set search_path='' as $$
declare c privado.nexo_beta_piloto_control;
begin
  select * into c from privado.nexo_beta_piloto_control where unico for update;
  if (select count(*) from privado.nexo_beta_invitados)>c.limite then
    raise exception 'Cupo del piloto completo.' using errcode='42501';
  end if;
  if c.altas_sociales then
    insert into privado.nexo_beta_red_permisos values(new.auth_id,true);
    insert into privado.nexo_fase5_permisos(auth_id,capacidad,activo)
      select new.auth_id,p,true from unnest(array['avatar','portada','publicar_permanente','editar_publicacion','archivar_publicacion',
        'comentar','archivar_comentario','social_perfil','social_seguir','social_solicitudes','social_guardar','social_bloquear',
        'social_reportar','bandeja_leer','bandeja_leer_todo']) p;
    insert into privado.nexo_fase8_interaccion_permisos(titular,capacidad,activo)
      select new.auth_id,p,true from unnest(array['leer','publicar','archivar','reaccionar']) p;
    insert into privado.nexo_fase8_push_cuentas(titular,activo) values(new.auth_id,true);
  end if;
  if c.altas_bitacora then
    insert into privado.nexo_beta_bitacora_permisos values(new.auth_id,true);
    insert into privado.nexo_fase8_bitacora_permisos(titular,capacidad,activo)
      select new.auth_id,p,true from unnest(array['leer','crear','editar','resultados','archivar','movimientos']) p;
  end if;
  return new;
end $$;
revoke execute on function privado.nexo_piloto_alta() from public,anon,authenticated,service_role;
create trigger nexo_beta_invitado_permisos after insert on privado.nexo_beta_invitados
  for each row execute function privado.nexo_piloto_alta();

create function privado.nexo_actor_social(datos jsonb,respaldo text)
returns uuid language plpgsql set search_path='' as $$
declare actor uuid;
begin
  perform privado.nexo_v1_comprobar(respaldo);
  select s.auth_id into actor from privado.nexo_beta_sesiones s
    join privado.nexo_beta_red_permisos r on r.auth_id=s.auth_id and r.activo
    join privado.nexo_beta_invitados g on g.auth_id=s.auth_id and g.suspendida is null
    join auth.users a on a.id=s.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
    where s.hash=encode(extensions.digest(datos->>'token','sha256'),'hex') and s.vence>now()
    for share of g,r;
  if found then return actor; end if;
  return privado.social_actor(datos,respaldo);
end $$;
revoke execute on function privado.nexo_actor_social(jsonb,text) from public,anon,authenticated,service_role;

create view privado.nexo_directorio_social as
  select v.auth_id,coalesce(nullif(s.perfil->>'nombre',''),nullif(u.nombre,'')) nombre,coalesce(s.perfil->>'bio',u.perfil->>'bio','') bio
    from privado.nexo_v1_cuentas v join public.usuarios u on u.chat_id=v.usuario and u.activo
    join auth.users a on a.id=v.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
    left join privado.nexo_fase5_personal s on s.auth_id=v.auth_id
  union all
  select g.auth_id,nullif(g.perfil->>'nombre',''),coalesce(g.perfil->>'bio','')
    from privado.nexo_beta_invitados g join privado.nexo_beta_red_permisos r on r.auth_id=g.auth_id and r.activo
    join auth.users a on a.id=g.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
    where g.suspendida is null and not exists(select from privado.nexo_v1_cuentas v where v.auth_id=g.auth_id);
revoke all on privado.nexo_directorio_social from public,anon,authenticated,service_role;

create or replace view privado.social_identidades as
  select p.auth_id,p.id,p.alias,p.privado,p.descubrible,coalesce(d.nombre,p.alias) nombre,d.bio
    from privado.social_perfiles p join privado.nexo_directorio_social d using(auth_id)
   where not exists(select from privado.social_ocultos h where h.tipo='perfil' and h.objetivo=p.id);

create or replace function public.nexo_fase5_publicaciones(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := privado.nexo_actor_social(p_datos,p_respaldo);
  modo text := coalesce(p_datos->>'modo','cronologico');
  v_perfil uuid := nullif(p_datos->>'perfil','')::uuid;
  ultimo record;
begin
  if p_accion='foto' then
    return (select to_jsonb(replace(encode(p.foto,'base64'),chr(10),'')) from privado.nexo_fase5_publicaciones p
      where p.id=(p_datos->>'id')::uuid and privado.social_visible(actor,p) and p.foto is not null);
  end if;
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
      coalesce(i.nombre,d.nombre) autor,i.id autor_id,p.foto is not null tiene_foto,
      g.publicacion is not null guardado
    from privado.nexo_fase5_publicaciones p
    join privado.nexo_directorio_social d on d.auth_id=p.autor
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

create or replace function privado.nexo_fase5_publicaciones(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid;
  v_id uuid;
  v_version integer;
  v_texto text := btrim(p_datos->>'texto');
  v_enlace text := p_datos->>'enlace';
  v_visibilidad text := p_datos->>'visibilidad';
  foto_v bytea;
  jpeg text := p_datos->>'foto';
  v_uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  v_actor := privado.nexo_actor_social(p_datos,p_respaldo);

  if p_accion not in ('publicar_permanente', 'editar_publicacion', 'archivar_publicacion') then
    raise exception 'Operación inválida.' using errcode = '22023';
  end if;
  perform 1 from privado.nexo_fase5_permisos
   where auth_id = v_actor and capacidad = p_accion and activo for no key update;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;
  if coalesce(p_datos->>'id', '') !~ v_uuid_pattern then raise exception 'Publicación inválida.' using errcode = '22023'; end if;
  v_id := (p_datos->>'id')::uuid;

  if p_accion <> 'publicar_permanente' then
    if coalesce(p_datos->>'version', '') !~ '^[1-9][0-9]{0,8}$' then
      raise exception 'Versión inválida.' using errcode = '22023';
    end if;
    v_version := (p_datos->>'version')::integer;
  end if;
  if p_accion <> 'archivar_publicacion' then
    if jpeg is not null then
      if length(jpeg)>240000 or jpeg !~ '^[A-Za-z0-9+/]+={0,2}$' or length(jpeg)%4<>0 then
        raise exception 'Foto invalida.' using errcode='22023';
      end if;
      foto_v := decode(jpeg,'base64');
      if substring(foto_v from 1 for 3)<>decode('ffd8ff','hex') then
        raise exception 'Foto invalida.' using errcode='22023';
      end if;
    end if;
    if jsonb_typeof(p_datos->'texto') is distinct from 'string'
       or not coalesce(v_visibilidad in ('privada','comunidad'),false)
       or char_length(v_texto) > 1000
       or (v_texto = '' and v_enlace is null and foto_v is null and not exists (
         select from privado.nexo_fase5_publicaciones where id=v_id and autor=v_actor and foto is not null and not (p_datos ? 'foto')))
       or (v_enlace is not null and (char_length(v_enlace) > 500 or v_enlace !~ '^https://[^[:space:]@/]+(/[^[:space:]]*)?$')) then
      raise exception 'Publicación inválida.' using errcode = '22023';
    end if;
  end if;

  if p_accion = 'publicar_permanente' then
    if not exists (select from privado.nexo_fase5_publicaciones where id = v_id and autor = v_actor)
       and (select count(*) from (select id from privado.nexo_fase5_publicaciones
                         where autor = v_actor and creada > now() - interval '1 minute' limit 5) r) >= 5 then
      return '{"limite":true}'::jsonb;
    end if;
    insert into privado.nexo_fase5_publicaciones (id, autor, texto, enlace, visibilidad,foto)
      values (v_id,v_actor,v_texto,v_enlace,v_visibilidad,foto_v) on conflict (id) do nothing;
    if exists (select from privado.nexo_fase5_publicaciones where id = v_id and autor = v_actor
                 and archivada is null and texto = v_texto and enlace is not distinct from v_enlace and visibilidad = v_visibilidad and foto is not distinct from foto_v) then
      return jsonb_build_object('id',v_id);
    end if;
    return '{"conflicto":true}'::jsonb;
  end if;

  if p_accion = 'archivar_publicacion' then
    update privado.nexo_fase5_publicaciones set archivada = now(), version = version + 1
      where id = v_id and autor = v_actor and version = v_version and archivada is null;
  else
    update privado.nexo_fase5_publicaciones
      set texto = v_texto, enlace = v_enlace, visibilidad = v_visibilidad,
          foto=case when p_datos ? 'foto' then foto_v else foto end, version = version + 1
      where id = v_id and autor = v_actor and version = v_version and archivada is null;
  end if;
  if not found then return '{"conflicto":true}'::jsonb; end if;
  return jsonb_build_object('id',v_id);
end;
$$;

create or replace function privado.nexo_fase5_comentarios(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid;
  v_post uuid;
  v_padre uuid;
  v_id uuid;
  v_texto text := btrim(p_datos->>'texto');
  v_uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  v_actor := privado.nexo_actor_social(p_datos,p_respaldo);
  if coalesce(p_datos->>'publicacion','') !~ v_uuid_pattern
     or (p_datos->>'padre' is not null and p_datos->>'padre' !~ v_uuid_pattern) then
    raise exception 'Hilo inválido.' using errcode = '22023';
  end if;
  v_post := (p_datos->>'publicacion')::uuid;
  v_padre := (p_datos->>'padre')::uuid;

  perform 1 from privado.nexo_fase5_publicaciones p
   where p.id=v_post and privado.social_visible(v_actor,p) for share;
  if not found then raise exception 'Hilo no disponible.' using errcode='42501'; end if;
  if v_padre is not null then
    perform 1 from privado.nexo_fase5_comentarios p where p.publicacion=v_post and p.id=v_padre
        and p.padre is null and privado.social_comentario_visible(v_actor,p) for share;
    if not found then raise exception 'Hilo no disponible.' using errcode='42501'; end if;
  end if;

  if p_accion not in ('comentar','archivar_comentario') or coalesce(p_datos->>'id','') !~ v_uuid_pattern then
    raise exception 'Comentario inválido.' using errcode = '22023';
  end if;
  v_id := (p_datos->>'id')::uuid;
  perform 1 from privado.nexo_fase5_permisos
   where auth_id=v_actor and capacidad=p_accion and activo for no key update;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;

  if p_accion='archivar_comentario' then
    update privado.nexo_fase5_comentarios set archivada=now()
     where id=v_id and publicacion=v_post and autor=v_actor and archivada is null;
    if not found then return '{"conflicto":true}'::jsonb; end if;
  else
    if jsonb_typeof(p_datos->'texto') is distinct from 'string' or char_length(v_texto) not between 1 and 500 then
      raise exception 'Comentario inválido.' using errcode = '22023';
    end if;
    if not exists (select from privado.nexo_fase5_comentarios where id=v_id and autor=v_actor)
       and (select count(*) from (select id from privado.nexo_fase5_comentarios
                       where autor=v_actor and creada > now()-interval '1 minute' limit 8) r)>=8 then
      return '{"limite":true}'::jsonb;
    end if;
    insert into privado.nexo_fase5_comentarios(id,publicacion,padre,autor,texto)
      values (v_id,v_post,v_padre,v_actor,v_texto) on conflict(id) do nothing;
    if not exists (select from privado.nexo_fase5_comentarios where id=v_id and publicacion=v_post and autor=v_actor
                   and padre is not distinct from v_padre and texto=v_texto and archivada is null) then
      return '{"conflicto":true}'::jsonb;
    end if;
  end if;
  return jsonb_build_object('id',v_id);
end;
$$;

create or replace function public.nexo_fase5_medios(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_auth uuid;
  v_cambio jsonb := p_datos->'cambio';
  v_base64 text;
begin
  v_auth:=privado.nexo_actor_social(p_datos,p_respaldo);

  if p_accion = 'leer' then
    return (select coalesce(jsonb_object_agg(clase, case when jpeg is null then null
      else 'data:image/jpeg;base64,' || replace(encode(jpeg, 'base64'), chr(10), '') end), '{}'::jsonb)
      from privado.nexo_fase5_medios where auth_id = v_auth);
  end if;
  if p_accion not in ('avatar', 'portada') then
    raise exception 'Operación de imagen inválida.' using errcode = '22023';
  end if;
  perform 1 from privado.nexo_fase5_permisos
    where auth_id = v_auth and capacidad = p_accion and activo for share;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;
  if v_cambio is null or jsonb_typeof(v_cambio) not in ('null', 'string') then
    raise exception 'Imagen inválida.' using errcode = '22023';
  end if;
  if v_cambio <> 'null'::jsonb then
    v_base64 := v_cambio #>> '{}';
    if length(v_base64) > 253336 or v_base64 !~ '^[a-zA-Z0-9+/]+={0,2}$' or length(v_base64) % 4 <> 0 then
      raise exception 'Imagen inválida.' using errcode = '22023';
    end if;
  end if;
  insert into privado.nexo_fase5_medios(auth_id, clase, jpeg)
    values (v_auth, p_accion, decode(v_base64, 'base64'))
  on conflict (auth_id, clase) do update set jpeg = excluded.jpeg;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.nexo_fase5_social(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  accion alias for $1;
  datos alias for $2;
  respaldo alias for $3;
  actor uuid := privado.nexo_actor_social(datos,respaldo);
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
      'foto',case when visible then (select 'data:image/jpeg;base64,'||replace(encode(jpeg,'base64'),chr(10),'')
        from privado.nexo_fase5_medios where auth_id=perfil.auth_id and clase='avatar') end,
      'portada',case when visible then (select 'data:image/jpeg;base64,'||replace(encode(jpeg,'base64'),chr(10),'')
        from privado.nexo_fase5_medios where auth_id=perfil.auth_id and clase='portada') end,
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

create or replace function public.nexo_fase5_avisos(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := privado.nexo_actor_social(p_datos,p_respaldo);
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
  if exists(select from privado.nexo_beta_invitados where auth_id=actor) then
    if p_accion='bandeja_leer_todo' then perform privado.social_permiso(actor,'bandeja_leer_todo'); end if;
    if p_accion not in ('bandeja','bandeja_n','bandeja_leer_todo') then
      raise exception 'Aviso no disponible.' using errcode='42501';
    end if;
    historico:='{"n":0,"no_leidas":0,"lista":[]}'::jsonb;
  else
    historico := privado.nexo_fase5_avisos(p_accion,p_datos,p_respaldo);
  end if;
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

create or replace function public.nexo_fase5_comentarios(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := privado.nexo_actor_social(p_datos,p_respaldo);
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

create or replace function public.nexo_fase8_interacciones(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := privado.nexo_actor_social(p_datos,p_respaldo);
  permiso text := case p_accion when 'historias' then 'leer' when 'reacciones' then 'leer'
    when 'publicar' then 'publicar' when 'archivar' then 'archivar' when 'reaccionar' then 'reaccionar' end;
  clave uuid := (p_datos->>'id')::uuid;
  historia privado.nexo_fase8_historias;
  mensaje text := btrim(p_datos->>'texto');
  ambito text := p_datos->>'visibilidad';
  permisos jsonb;
begin
  if permiso is null then raise exception 'Operación inválida.' using errcode='22023'; end if;
  if not exists (select from privado.social_identidades where auth_id=actor) then
    raise exception 'Perfil social no disponible.' using errcode='42501';
  end if;
  perform 1 from privado.nexo_fase8_interaccion_permisos where titular=actor and capacidad='leer' and activo for share;
  if not found then raise exception 'Interacción no autorizada.' using errcode='42501'; end if;
  if permiso<>'leer' then
    perform 1 from privado.nexo_fase8_interaccion_permisos where titular=actor and capacidad=permiso and activo for share;
    if not found then raise exception 'Interacción no autorizada.' using errcode='42501'; end if;
  end if;
  select jsonb_agg(capacidad order by capacidad) into permisos
  from privado.nexo_fase8_interaccion_permisos where titular=actor and activo;

  if p_accion='historias' then
    return jsonb_build_object('permisos',permisos,'historias',coalesce((
      select jsonb_agg(to_jsonb(h) order by h.creada desc,h.id)
      from (
        select s.id,s.texto,s.visibilidad,s.creada,s.autor=actor as mia,i.nombre,i.id as perfil
        from privado.nexo_fase8_historias s join privado.social_identidades i on i.auth_id=s.autor
        where not s.archivada and s.creada>now()-interval '24 hours'
          and (s.autor=actor or (s.visibilidad='seguidores' and privado.social_contenido_perfil(actor,s.autor)
            and privado.social_seguidor(actor,s.autor)))
        order by s.creada desc,s.id limit 50
      ) h
    ),'[]'::jsonb));
  elsif p_accion='reacciones' then
    if jsonb_typeof(p_datos->'ids') is distinct from 'array' or jsonb_array_length(p_datos->'ids')>30 then
      raise exception 'Publicaciones inválidas.' using errcode='22023';
    end if;
    return jsonb_build_object('puede_reaccionar',permisos ? 'reaccionar','reacciones',coalesce((
      select jsonb_object_agg(p.id,jsonb_build_object(
        'total',(select count(*) from privado.nexo_fase8_reacciones r
                 join privado.social_identidades i on i.auth_id=r.autor
                 where r.publicacion=p.id and r.activa and not privado.social_separados(actor,r.autor)),
        'mia',exists (select from privado.nexo_fase8_reacciones r where r.publicacion=p.id and r.autor=actor and r.activa)
      ))
      from privado.nexo_fase5_publicaciones p
      where p.id in (select value::uuid from jsonb_array_elements_text(p_datos->'ids'))
        and privado.social_visible(actor,p)
    ),'{}'::jsonb));
  end if;

  if clave is null then raise exception 'Identificador requerido.' using errcode='22023'; end if;
  if p_accion='publicar' then
    if jsonb_typeof(p_datos->'texto') is distinct from 'string' or char_length(mensaje) not between 1 and 300
       or ambito is null or ambito not in ('privada','seguidores') then
      raise exception 'Historia inválida.' using errcode='22023';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(actor::text,8));
    select * into historia from privado.nexo_fase8_historias where id=clave;
    if found then
      if historia.autor=actor and historia.texto=mensaje and historia.visibilidad=ambito then
        return jsonb_build_object('id',clave);
      end if;
      return '{"conflicto":true}'::jsonb;
    end if;
    if (select count(*) from privado.nexo_fase8_historias where autor=actor and creada>now()-interval '24 hours')>=10 then
      return '{"limite":true}'::jsonb;
    end if;
    insert into privado.nexo_fase8_historias (id,autor,texto,visibilidad)
    values (clave,actor,mensaje,ambito) on conflict (id) do nothing;
  elsif p_accion='archivar' then
    update privado.nexo_fase8_historias set archivada=true where id=clave and autor=actor;
  else
    if jsonb_typeof(p_datos->'activa') is distinct from 'boolean' then
      raise exception 'Reacción inválida.' using errcode='22023';
    end if;
    perform 1 from privado.nexo_fase5_publicaciones p
      where p.id=clave and p.autor<>actor and privado.social_visible(actor,p) for share;
    if not found then return null; end if;
    insert into privado.nexo_fase8_reacciones(publicacion,autor,activa)
    values (clave,actor,(p_datos->>'activa')::boolean)
    on conflict (publicacion,autor) do update set activa=excluded.activa;
  end if;
  if not found then return null; end if;
  return jsonb_build_object('id',clave);
end $$;

create or replace function public.nexo_fase8_push(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := privado.nexo_actor_social(p_datos,p_respaldo);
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

create or replace function public.nexo_fase8_push_diagnostico(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := privado.nexo_actor_social(p_datos,p_respaldo);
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

notify pgrst,'reload schema';
commit;
