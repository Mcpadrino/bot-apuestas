begin;

alter table privado.nexo_fase5_permisos
  drop constraint nexo_fase5_permisos_capacidad_check,
  add constraint nexo_fase5_permisos_capacidad_check
    check (capacidad in ('perfil_texto', 'tema', 'fav', 'avatar', 'portada'));

create table privado.nexo_fase5_medios (
  auth_id uuid not null references privado.nexo_v1_cuentas(auth_id),
  clase text not null check (clase in ('avatar', 'portada')),
  jpeg bytea,
  primary key (auth_id, clase),
  check (jpeg is null or (octet_length(jpeg) between 4 and (case clase when 'avatar' then 65536 else 190000 end)
    and substring(jpeg from 1 for 3) = decode('ffd8ff', 'hex')
    and substring(jpeg from octet_length(jpeg) - 1) = decode('ffd9', 'hex')))
);
alter table privado.nexo_fase5_medios enable row level security;
revoke all on privado.nexo_fase5_medios from public, anon, authenticated, service_role;

create function public.nexo_fase5_medios(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_auth uuid;
  v_cambio jsonb := p_datos->'cambio';
  v_base64 text;
begin
  -- Reuse the established approval, verified identity and session lock.
  perform public.nexo_fase5_personal('leer', p_datos, p_respaldo);
  select auth_id into strict v_auth from privado.nexo_v1_sesiones
    where token_hash = encode(extensions.digest(p_datos->>'token', 'sha256'), 'hex');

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

revoke execute on function public.nexo_fase5_medios(text,jsonb,text) from public, anon, authenticated;
grant execute on function public.nexo_fase5_medios(text,jsonb,text) to service_role;
notify pgrst, 'reload schema';

commit;
