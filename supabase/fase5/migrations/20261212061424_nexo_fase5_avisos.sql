begin;

alter table privado.nexo_fase5_permisos
  drop constraint nexo_fase5_permisos_capacidad_check,
  add constraint nexo_fase5_permisos_capacidad_check
    check (capacidad in ('perfil_texto', 'tema', 'fav', 'avatar', 'portada', 'bandeja_leer', 'bandeja_leer_todo'));

create table privado.nexo_fase5_avisos_leidos (
  auth_id uuid not null references privado.nexo_v1_cuentas(auth_id),
  aviso_id bigint not null,
  leido timestamptz not null default now(),
  primary key (auth_id, aviso_id)
);
alter table privado.nexo_fase5_avisos_leidos enable row level security;
revoke all on privado.nexo_fase5_avisos_leidos from public, anon, authenticated, service_role;

create function public.nexo_fase5_avisos(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_auth uuid;
  v_usuario text;
  v_id bigint;
  v_numero bigint;
  v_lista jsonb;
begin
  perform public.nexo_fase5_personal('leer', p_datos, p_respaldo);
  select s.auth_id, c.usuario into strict v_auth, v_usuario
    from privado.nexo_v1_sesiones s join privado.nexo_v1_cuentas c on c.auth_id = s.auth_id
   where s.token_hash = encode(extensions.digest(p_datos->>'token', 'sha256'), 'hex');

  if p_accion in ('bandeja', 'bandeja_n') then
    select (
      select count(*) from public.avisos_bandeja a
       where a.usuario = v_usuario and a.leido is null and a.creado > now() - interval '30 days'
         and not exists (select 1 from privado.nexo_fase5_avisos_leidos l
                         where l.auth_id = v_auth and l.aviso_id = a.id)
    ), case when p_accion = 'bandeja' then (
      select coalesce(jsonb_agg(to_jsonb(b) - 'id_num' order by b.creado desc, b.id_num desc), '[]'::jsonb)
        from (
          select a.id::text as id, a.id as id_num, a.tipo, a.titulo, a.cuerpo, a.url, a.img, a.creado,
                 coalesce(a.leido, l.leido) as leido
            from public.avisos_bandeja a
            left join privado.nexo_fase5_avisos_leidos l on l.auth_id = v_auth and l.aviso_id = a.id
           where a.usuario = v_usuario order by a.creado desc, a.id desc limit 80
        ) b
    ) end into v_numero, v_lista;
    if p_accion = 'bandeja_n' then return jsonb_build_object('n', v_numero); end if;
    return jsonb_build_object('no_leidas', v_numero, 'lista', v_lista, 'permisos',
      coalesce((select jsonb_agg(capacidad order by capacidad) from privado.nexo_fase5_permisos
                where auth_id = v_auth and activo and capacidad in ('bandeja_leer', 'bandeja_leer_todo')), '[]'::jsonb));
  end if;

  if p_accion not in ('bandeja_leer', 'bandeja_leer_todo') then
    raise exception 'Operación de avisos inválida.' using errcode = '22023';
  end if;
  perform 1 from privado.nexo_fase5_permisos
    where auth_id = v_auth and capacidad = p_accion and activo for share;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;

  if p_accion = 'bandeja_leer' then
    if coalesce(p_datos->>'id', '') !~ '^[1-9][0-9]{0,18}$'
       or (length(p_datos->>'id') = 19 and p_datos->>'id' > '9223372036854775807') then
      raise exception 'Aviso inválido.' using errcode = '22023';
    end if;
    v_id := (p_datos->>'id')::bigint;
  end if;
  insert into privado.nexo_fase5_avisos_leidos(auth_id, aviso_id)
    select v_auth, a.id from public.avisos_bandeja a
     where a.usuario = v_usuario and a.leido is null and (v_id is null or a.id = v_id)
       and not exists (select 1 from privado.nexo_fase5_avisos_leidos l
                       where l.auth_id = v_auth and l.aviso_id = a.id)
     order by a.id
  on conflict (auth_id, aviso_id) do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.nexo_fase5_avisos(text,jsonb,text) from public, anon, authenticated;
grant execute on function public.nexo_fase5_avisos(text,jsonb,text) to service_role;
notify pgrst, 'reload schema';

commit;
