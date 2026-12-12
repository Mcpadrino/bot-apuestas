begin;

alter table privado.nexo_fase5_permisos
  drop constraint nexo_fase5_permisos_capacidad_check,
  add constraint nexo_fase5_permisos_capacidad_check check (capacidad in (
    'perfil_texto', 'tema', 'fav', 'avatar', 'portada', 'bandeja_leer', 'bandeja_leer_todo',
    'publicar_permanente', 'editar_publicacion', 'archivar_publicacion', 'comentar', 'archivar_comentario'
  ));

create table privado.nexo_fase5_comentarios (
  id uuid primary key,
  publicacion uuid not null references privado.nexo_fase5_publicaciones(id),
  padre uuid,
  autor uuid not null references privado.nexo_v1_cuentas(auth_id),
  texto text not null check (char_length(btrim(texto)) between 1 and 500),
  creada timestamptz not null default now(),
  archivada timestamptz,
  unique (publicacion,id),
  foreign key (publicacion,padre) references privado.nexo_fase5_comentarios(publicacion,id),
  check (id is distinct from padre)
);
create index nexo_fase5_comentarios_hilo on privado.nexo_fase5_comentarios (publicacion,padre,creada,id)
  where archivada is null;
create index nexo_fase5_comentarios_autor on privado.nexo_fase5_comentarios (autor,creada desc);
alter table privado.nexo_fase5_comentarios enable row level security;
revoke all on privado.nexo_fase5_comentarios from public, anon, authenticated, service_role;

create function public.nexo_fase5_comentarios(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid;
  v_estado jsonb;
  v_post uuid;
  v_padre uuid;
  v_id uuid;
  v_fecha timestamptz;
  v_texto text := btrim(p_datos->>'texto');
  v_uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  v_estado := public.nexo_fase5_personal('leer',p_datos,p_respaldo);
  select auth_id into strict v_actor from privado.nexo_v1_sesiones
   where token_hash = encode(extensions.digest(p_datos->>'token','sha256'),'hex');
  if coalesce(p_datos->>'publicacion','') !~ v_uuid_pattern
     or (p_datos->>'padre' is not null and p_datos->>'padre' !~ v_uuid_pattern) then
    raise exception 'Hilo inválido.' using errcode = '22023';
  end if;
  v_post := (p_datos->>'publicacion')::uuid;
  v_padre := (p_datos->>'padre')::uuid;

  perform 1 from privado.nexo_fase5_publicaciones p
    join privado.nexo_v1_cuentas c on c.auth_id=p.autor
    join auth.users au on au.id=c.auth_id and au.email_confirmed_at is not null and au.deleted_at is null
    join public.usuarios u on u.chat_id=c.usuario and u.activo
   where p.id=v_post and p.archivada is null and (p.autor=v_actor or p.visibilidad='comunidad')
   for share of p;
  if not found then raise exception 'Hilo no disponible.' using errcode = '42501'; end if;
  if v_padre is not null then
    perform 1 from privado.nexo_fase5_comentarios p
      join privado.nexo_v1_cuentas c on c.auth_id=p.autor
      join auth.users au on au.id=c.auth_id and au.email_confirmed_at is not null and au.deleted_at is null
      join public.usuarios u on u.chat_id=c.usuario and u.activo
     where p.publicacion=v_post and p.id=v_padre and p.padre is null and p.archivada is null for share of p;
    if not found then raise exception 'Hilo no disponible.' using errcode = '42501'; end if;
  end if;

  if p_accion = 'comentarios_nexo' then
    if p_datos ? 'cursor' then
      if coalesce(p_datos#>>'{cursor,id}','') !~ v_uuid_pattern
         or coalesce(p_datos#>>'{cursor,creada}','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$' then
        raise exception 'Cursor inválido.' using errcode = '22023';
      end if;
      v_id := (p_datos#>>'{cursor,id}')::uuid;
      v_fecha := (p_datos#>>'{cursor,creada}')::timestamptz;
    end if;
    return (
      with pagina as (
        select m.id,m.texto,m.creada,m.autor=v_actor as mio,
               coalesce(nullif(s.perfil->>'nombre',''),u.nombre) as autor
          from privado.nexo_fase5_comentarios m
          join privado.nexo_v1_cuentas c on c.auth_id=m.autor
          join auth.users au on au.id=c.auth_id and au.email_confirmed_at is not null and au.deleted_at is null
          join public.usuarios u on u.chat_id=c.usuario and u.activo
          left join privado.nexo_fase5_personal s on s.auth_id=m.autor
         where m.publicacion=v_post and m.padre is not distinct from v_padre and m.archivada is null
           and (v_id is null or (m.creada,m.id) > (v_fecha,v_id))
         order by m.creada,m.id limit 21
      ), visibles as (select * from pagina order by creada,id limit 20)
      select jsonb_build_object(
        'lista',coalesce((select jsonb_agg(to_jsonb(v) order by v.creada,v.id) from visibles v),'[]'::jsonb),
        'siguiente',case when (select count(*) from pagina)>20 then
          (select jsonb_build_object('id',id,'creada',to_char(creada at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
            from visibles order by creada desc,id desc limit 1) end,
        'comentar',(v_estado->'capacidades') ? 'comentar',
        'archivar',(v_estado->'capacidades') ? 'archivar_comentario'
      )
    );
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

revoke execute on function public.nexo_fase5_comentarios(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_fase5_comentarios(text,jsonb,text) to service_role;
notify pgrst,'reload schema';

commit;
