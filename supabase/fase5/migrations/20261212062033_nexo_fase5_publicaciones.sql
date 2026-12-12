begin;

alter table privado.nexo_fase5_permisos
  drop constraint nexo_fase5_permisos_capacidad_check,
  add constraint nexo_fase5_permisos_capacidad_check check (capacidad in (
    'perfil_texto', 'tema', 'fav', 'avatar', 'portada', 'bandeja_leer', 'bandeja_leer_todo',
    'publicar_permanente', 'editar_publicacion', 'archivar_publicacion'
  ));

create table privado.nexo_fase5_publicaciones (
  id uuid primary key,
  autor uuid not null references privado.nexo_v1_cuentas(auth_id),
  texto text not null check (char_length(texto) <= 1000),
  enlace text check (char_length(enlace) <= 500 and enlace ~ '^https://[^[:space:]@/]+(/[^[:space:]]*)?$'),
  visibilidad text not null default 'privada' check (visibilidad in ('privada', 'comunidad')),
  creada timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  archivada timestamptz,
  check (char_length(btrim(texto)) > 0 or enlace is not null)
);
create index nexo_fase5_publicaciones_feed on privado.nexo_fase5_publicaciones (creada desc, id desc)
  where archivada is null;
create index nexo_fase5_publicaciones_autor on privado.nexo_fase5_publicaciones (autor, creada desc);
alter table privado.nexo_fase5_publicaciones enable row level security;
revoke all on privado.nexo_fase5_publicaciones from public, anon, authenticated, service_role;

create function public.nexo_fase5_publicaciones(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid;
  v_estado jsonb;
  v_id uuid;
  v_version integer;
  v_fecha timestamptz;
  v_texto text := btrim(p_datos->>'texto');
  v_enlace text := p_datos->>'enlace';
  v_visibilidad text := p_datos->>'visibilidad';
  v_uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  v_estado := public.nexo_fase5_personal('leer', p_datos, p_respaldo);
  select auth_id into strict v_actor from privado.nexo_v1_sesiones
   where token_hash = encode(extensions.digest(p_datos->>'token', 'sha256'), 'hex');

  if p_accion = 'publicaciones_nexo' then
    if p_datos ? 'cursor' then
      if coalesce(p_datos#>>'{cursor,id}', '') !~ v_uuid_pattern
         or coalesce(p_datos#>>'{cursor,creada}', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+]00:00)$' then
        raise exception 'Cursor inválido.' using errcode = '22023';
      end if;
      v_id := (p_datos#>>'{cursor,id}')::uuid;
      v_fecha := (p_datos#>>'{cursor,creada}')::timestamptz;
    end if;
    return (
      with pagina as (
        select p.id, p.texto, p.enlace, p.visibilidad, p.creada, p.version, p.autor = v_actor as mio,
               coalesce(nullif(s.perfil->>'nombre',''), u.nombre) as autor
          from privado.nexo_fase5_publicaciones p
          join privado.nexo_v1_cuentas c on c.auth_id = p.autor
          join auth.users au on au.id = c.auth_id and au.email_confirmed_at is not null and au.deleted_at is null
          join public.usuarios u on u.chat_id = c.usuario and u.activo
          left join privado.nexo_fase5_personal s on s.auth_id = p.autor
         where p.archivada is null and (p.autor = v_actor or p.visibilidad = 'comunidad')
           and (v_id is null or (p.creada,p.id) < (v_fecha,v_id))
         order by p.creada desc,p.id desc limit 21
      ), visibles as (
        select * from pagina order by creada desc,id desc limit 20
      )
      select jsonb_build_object(
        'lista', coalesce((select jsonb_agg(to_jsonb(v) order by v.creada desc,v.id desc) from visibles v), '[]'::jsonb),
        'siguiente', case when (select count(*) from pagina) > 20 then
          (select jsonb_build_object('id',v.id,'creada',to_char(v.creada at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
             from visibles v order by v.creada,v.id limit 1) end,
        'permisos', (select coalesce(jsonb_agg(capacidad), '[]'::jsonb)
                       from jsonb_array_elements_text(v_estado->'capacidades') a(capacidad)
                      where capacidad in ('publicar_permanente','editar_publicacion','archivar_publicacion'))
      )
    );
  end if;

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
    if jsonb_typeof(p_datos->'texto') is distinct from 'string'
       or not coalesce(v_visibilidad in ('privada','comunidad'),false)
       or char_length(v_texto) > 1000
       or (v_texto = '' and v_enlace is null)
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
    insert into privado.nexo_fase5_publicaciones (id, autor, texto, enlace, visibilidad)
      values (v_id,v_actor,v_texto,v_enlace,v_visibilidad) on conflict (id) do nothing;
    if exists (select from privado.nexo_fase5_publicaciones where id = v_id and autor = v_actor
                 and archivada is null and texto = v_texto and enlace is not distinct from v_enlace and visibilidad = v_visibilidad) then
      return jsonb_build_object('id',v_id);
    end if;
    return '{"conflicto":true}'::jsonb;
  end if;

  if p_accion = 'archivar_publicacion' then
    update privado.nexo_fase5_publicaciones set archivada = now(), version = version + 1
      where id = v_id and autor = v_actor and version = v_version and archivada is null;
  else
    update privado.nexo_fase5_publicaciones
      set texto = v_texto, enlace = v_enlace, visibilidad = v_visibilidad, version = version + 1
      where id = v_id and autor = v_actor and version = v_version and archivada is null;
  end if;
  if not found then return '{"conflicto":true}'::jsonb; end if;
  return jsonb_build_object('id',v_id);
end;
$$;

revoke execute on function public.nexo_fase5_publicaciones(text,jsonb,text) from public, anon, authenticated;
grant execute on function public.nexo_fase5_publicaciones(text,jsonb,text) to service_role;
notify pgrst, 'reload schema';

commit;
