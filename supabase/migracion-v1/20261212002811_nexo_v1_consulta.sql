-- Solo después de restaurar y verificar un respaldo del proyecto de Bitácora.
-- Esta migración es aditiva. No modifica las tablas existentes, sus ACL ni cron.
do $$
begin
  if to_regclass('public.usuarios') is null
     or to_regclass('privado.sesiones') is null
     or to_regprocedure('public.web(text,text,jsonb)') is null then
    raise exception 'Este esquema requiere la base de Bitácora V1 existente.';
  end if;
end;
$$;

create table privado.nexo_v1_control (
  unico boolean primary key default true check (unico),
  respaldo_sha text not null check (respaldo_sha ~ '^[a-f0-9]{64}$'),
  activo boolean not null default false
);
create table privado.nexo_v1_cuentas (
  auth_id uuid primary key references auth.users(id),
  usuario text not null unique references public.usuarios(chat_id),
  vinculado timestamptz not null default now(),
  terminos jsonb
);
create table privado.nexo_v1_sesiones (
  token_hash text primary key,
  auth_id uuid not null references privado.nexo_v1_cuentas(auth_id),
  expira timestamptz not null
);
create index nexo_v1_sesiones_auth on privado.nexo_v1_sesiones(auth_id);
alter table privado.nexo_v1_control enable row level security;
alter table privado.nexo_v1_cuentas enable row level security;
alter table privado.nexo_v1_sesiones enable row level security;
revoke all on privado.nexo_v1_control, privado.nexo_v1_cuentas, privado.nexo_v1_sesiones
  from public, anon, authenticated, service_role;

create function privado.nexo_v1_comprobar(p_respaldo text)
returns void language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not exists(select 1 from privado.nexo_v1_control where unico and activo and respaldo_sha = p_respaldo) then
    raise exception 'La consulta histórica no está habilitada.' using errcode = '42501';
  end if;
end;
$$;

-- Solo el operador de PostgreSQL puede vincular un UUID de Auth a una cuenta histórica.
-- El UUID debe pertenecer a un correo confirmado y la identidad histórica se verifica por separado.
create function privado.nexo_v1_vincular(p_auth_id uuid, p_usuario_web text)
returns void language plpgsql security invoker set search_path = ''
as $$
declare v_usuario text;
begin
  if not exists(
    select 1 from auth.users where id = p_auth_id and email_confirmed_at is not null and deleted_at is null
  ) then
    raise exception 'La identidad de correo debe estar confirmada.';
  end if;
  select chat_id into v_usuario from public.usuarios
  where usuario_web = lower(trim(p_usuario_web)) and activo;
  if v_usuario is null then raise exception 'La cuenta histórica no está disponible.'; end if;
  insert into privado.nexo_v1_cuentas(auth_id, usuario) values (p_auth_id, v_usuario);
end;
$$;

revoke execute on function privado.nexo_v1_comprobar(text), privado.nexo_v1_vincular(uuid,text)
  from public, anon, authenticated, service_role;

create function public.nexo_v1_identidad(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_token text;
  v_usuario text := p_datos->>'usuario';
  v_hash text := encode(extensions.digest(coalesce(p_datos->>'token', ''), 'sha256'), 'hex');
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if p_accion = 'estado' then return 'true'::jsonb; end if;

  if p_accion = 'resolver' then
    return (select to_jsonb(c.usuario)
      from privado.nexo_v1_sesiones s
      join privado.nexo_v1_cuentas c on c.auth_id = s.auth_id
      join auth.users a on a.id = c.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
      join public.usuarios u on u.chat_id = c.usuario and u.activo
      where s.token_hash = v_hash and s.expira > now());
  elsif p_accion = 'salir' then
    update privado.nexo_v1_sesiones set expira = now() where token_hash = v_hash and expira > now();
    return 'true'::jsonb;
  elsif p_accion = 'correo' then
    return (select to_jsonb(a.email)
      from privado.nexo_v1_cuentas c
      join auth.users a on a.id = c.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
      join public.usuarios u on u.chat_id = c.usuario and u.activo
      where c.usuario = v_usuario);
  elsif p_accion = 'terminos' then
    return (select coalesce(c.terminos, u.terminos, '{}'::jsonb)
      from privado.nexo_v1_cuentas c join public.usuarios u on u.chat_id = c.usuario
      where c.usuario = v_usuario and u.activo);
  elsif p_accion = 'aceptar_terminos' then
    update privado.nexo_v1_cuentas
    set terminos = jsonb_build_object('v', '2026-11-10', 'fecha', now(), 'medio', 'nexo')
    where usuario = v_usuario;
    return 'true'::jsonb;
  end if;

  v_id := (p_datos->>'id')::uuid;
  if p_accion = 'revocar' then
    update privado.nexo_v1_sesiones set expira = now() where auth_id = v_id and expira > now();
    return 'true'::jsonb;
  elsif p_accion = 'sesion' then
    if not exists(
      select 1 from privado.nexo_v1_cuentas c
      join auth.users a on a.id = c.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
      join public.usuarios u on u.chat_id = c.usuario and u.activo
      where c.auth_id = v_id
    ) then return null; end if;
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into privado.nexo_v1_sesiones (token_hash, auth_id, expira)
    values (encode(extensions.digest(v_token, 'sha256'), 'hex'), v_id, now() + interval '7 days');
    return jsonb_build_object('token', v_token);
  end if;
  raise exception 'Operación de identidad desconocida.';
end;
$$;

-- La RPC histórica limpiaba historias caducadas incluso en operaciones de lectura.
-- Esta variante de consulta filtra por vigencia y conserva íntegramente contenido e imágenes.
create function public.nexo_v1_comunidad(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_usuario text := p_datos->>'usuario';
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if not exists(select 1 from privado.nexo_v1_cuentas c join public.usuarios u on u.chat_id = c.usuario
                where c.usuario = v_usuario and u.activo) then
    raise exception 'Sin permiso de consulta.' using errcode = '42501';
  end if;

  if p_accion = 'imagen' then
    return (select to_jsonb(imagen) from public.publicaciones
      where id = (p_datos->>'id')::bigint and activa and expira > now() and imagen is not null);
  elsif p_accion = 'feed' then
    return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'autor', coalesce(nullif(u.nombre, ''), 'Alguien'),
      'uid', public.uid_publico(p.usuario), 'mio', p.usuario = v_usuario, 'historia', p.historia,
      'texto', p.texto, 'link', p.link, 'foto', p.imagen is not null, 'creada', p.creada, 'expira', p.expira,
      'apuesta', (select jsonb_build_object(
        'partido', a.partido, 'seleccion', a.seleccion, 'cuota', coalesce(a.cuota_original, a.cuota), 'casa', a.casa,
        'liga', a.liga, 'logo', a.logo, 'cartera', a.cartera, 'resultado', a.resultado, 'marcador', a.marcador, 'prob', a.prob,
        'monto', case when p.mostrar_monto then coalesce(a.monto_original, a.monto) end,
        'cobro', case when p.mostrar_monto then a.cobro end,
        'valor', case when a.prob is null then null else coalesce(a.cuota_original, a.cuota) * a.prob >= 1.03 end
      ) from public.apuestas a where a.id = p.apuesta_id and a.usuario = p.usuario),
      'reacciones', coalesce((select jsonb_object_agg(r.emoji, r.total) from (
        select emoji, count(*) total from public.reacciones
        where publicacion_id = p.id and activa group by emoji) r), '{}'::jsonb),
      'mias', coalesce((select jsonb_agg(emoji) from public.reacciones
        where publicacion_id = p.id and usuario = v_usuario and activa), '[]'::jsonb)
    ) order by p.creada, p.id), '[]'::jsonb)
    from (select * from public.publicaciones
      where activa and not muro and expira > now()
      order by creada desc, id desc limit 100) p
    left join public.usuarios u on u.chat_id = p.usuario);
  end if;
  raise exception 'Operación de consulta desconocida.';
end;
$$;

revoke execute on function public.nexo_v1_identidad(text,jsonb,text), public.nexo_v1_comunidad(text,jsonb,text)
  from public, anon, authenticated;
grant execute on function public.nexo_v1_identidad(text,jsonb,text), public.nexo_v1_comunidad(text,jsonb,text)
  to service_role;
notify pgrst, 'reload schema';
