-- Ejecutar después del bootstrap de Nexo en el proyecto aislado.
create table privado.nexo_altas (
  auth_id uuid primary key references auth.users(id) on delete cascade,
  codigo text not null,
  nombre text not null,
  terminos text not null,
  creada timestamptz not null default now()
);
create table privado.nexo_cuentas (
  auth_id uuid primary key references auth.users(id),
  usuario text not null unique references public.usuarios(chat_id)
);
alter table privado.nexo_altas enable row level security;
alter table privado.nexo_cuentas enable row level security;
revoke all on privado.nexo_altas, privado.nexo_cuentas from public, anon, authenticated;
create index nexo_sesiones_usuario on privado.sesiones(chat_id);
create index nexo_publicaciones_feed_cursor on public.publicaciones(creada desc, id desc) where activa and not muro;

-- La lectura de auth.users y la emisión de sesiones se mantienen del lado del servidor.
create function public.nexo_identidad(p_accion text, p_datos jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  aid uuid;
  acct text;
  secret text;
  alta privado.nexo_altas%rowtype;
  v_code text := upper(trim(coalesce(p_datos->>'codigo', '')));
begin
  if p_accion = 'invitacion' then
    return to_jsonb(exists(
      select 1 from privado.invitaciones where codigo = v_code and expira > now() and usos < usos_max
    ));
  end if;

  if p_accion = 'correo' then
    return (select to_jsonb(a.email)
      from privado.nexo_cuentas c
      join auth.users a on a.id = c.auth_id and a.email_confirmed_at is not null
      join public.usuarios u on u.chat_id = c.usuario and u.activo
      where c.usuario = p_datos->>'usuario');
  end if;

  aid := (p_datos->>'id')::uuid;
  if aid is null then return null; end if;

  if p_accion = 'preparar' then
    if char_length(trim(p_datos->>'nombre')) not between 2 and 40 or (p_datos->>'v') is distinct from '2026-11-10' then
      return 'false'::jsonb;
    end if;
    if not exists(select 1 from auth.users where id = aid and email_confirmed_at is null) then
      return 'false'::jsonb;
    end if;
    if not exists(select 1 from privado.invitaciones where codigo = v_code and expira > now() and usos < usos_max) then
      return 'false'::jsonb;
    end if;
    insert into privado.nexo_altas(auth_id, codigo, nombre, terminos)
    values (aid, v_code, trim(p_datos->>'nombre'), p_datos->>'v')
    on conflict (auth_id) do nothing;
    return 'true'::jsonb;
  end if;

  if p_accion = 'revocar' then
    update privado.sesiones set expira = now()
    where chat_id = (select usuario from privado.nexo_cuentas where auth_id = aid)
      and expira > now();
    return 'true'::jsonb;
  end if;

  if p_accion <> 'sesion' or not exists(
    select 1 from auth.users where id = aid and email_confirmed_at is not null and deleted_at is null
  ) then
    return null;
  end if;

  -- Serializa el primer acceso de cada identidad y el consumo del código compartido.
  perform pg_advisory_xact_lock(hashtextextended(aid::text, 413));
  select usuario into acct from privado.nexo_cuentas where auth_id = aid;
  if acct is null then
    select * into alta from privado.nexo_altas where auth_id = aid;
    if alta.auth_id is null then return null; end if;
    update privado.invitaciones set usos = usos + 1
     where codigo = alta.codigo and expira > now() and usos < usos_max;
    if not found then return null; end if;
    acct := 'w' || replace(aid::text, '-', '');
    insert into public.usuarios(chat_id, nombre, terminos)
    values (acct, alta.nombre, jsonb_build_object('v', alta.terminos, 'fecha', now(), 'medio', 'nexo'));
    insert into privado.nexo_cuentas(auth_id, usuario) values (aid, acct);
    delete from privado.nexo_altas where auth_id = aid;
  end if;

  if not exists(select 1 from public.usuarios where chat_id = acct and activo) then return null; end if;
  secret := encode(extensions.gen_random_bytes(32), 'hex');
  insert into privado.sesiones(token_hash, chat_id, expira)
  values (encode(extensions.digest(secret, 'sha256'), 'hex'), acct, now() + interval '7 days');
  return jsonb_build_object('token', secret);
end;
$$;

revoke all on function public.nexo_identidad(text, jsonb) from public, anon, authenticated;
grant execute on function public.nexo_identidad(text, jsonb) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nexo-imagenes', 'nexo-imagenes', false, 600000, array['image/jpeg','image/png','image/webp']);

notify pgrst, 'reload schema';
