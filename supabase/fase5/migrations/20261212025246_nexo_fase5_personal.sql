begin;

create table privado.nexo_fase5_permisos (
  auth_id uuid not null references privado.nexo_v1_cuentas(auth_id),
  capacidad text not null check (capacidad in ('perfil_texto', 'tema', 'fav')),
  activo boolean not null default false,
  primary key (auth_id, capacidad)
);

create table privado.nexo_fase5_personal (
  auth_id uuid primary key references privado.nexo_v1_cuentas(auth_id),
  perfil jsonb not null default '{}',
  tema jsonb not null default '{}',
  equipo jsonb,
  actualizado timestamptz not null default now(),
  check (jsonb_typeof(perfil) = 'object' and octet_length(perfil::text) <= 2048),
  check (jsonb_typeof(tema) = 'object' and octet_length(tema::text) <= 8000),
  check (equipo is null or (jsonb_typeof(equipo) in ('object', 'null') and octet_length(equipo::text) <= 4096))
);

alter table privado.nexo_fase5_permisos enable row level security;
alter table privado.nexo_fase5_personal enable row level security;
revoke all on privado.nexo_fase5_permisos, privado.nexo_fase5_personal from public, anon, authenticated, service_role;

create function public.nexo_fase5_personal(p_accion text, p_datos jsonb, p_respaldo text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_auth uuid;
  v_token text := p_datos->>'token';
  v_cambio jsonb := p_datos->'cambio';
  v_equipo jsonb;
  v_lista jsonb;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if v_token is null or v_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Sesión no válida.' using errcode = '42501';
  end if;

  select s.auth_id into v_auth
  from privado.nexo_v1_sesiones s
  join privado.nexo_v1_cuentas c on c.auth_id = s.auth_id
  join auth.users a on a.id = s.auth_id and a.email_confirmed_at is not null and a.deleted_at is null
  join public.usuarios u on u.chat_id = c.usuario and u.activo
  where s.token_hash = encode(extensions.digest(v_token, 'sha256'), 'hex') and s.expira > now()
  for share of s;
  if v_auth is null then raise exception 'Sesión no válida.' using errcode = '42501'; end if;

  if p_accion = 'leer' then
    return jsonb_build_object(
      'capacidades', (select coalesce(jsonb_agg(capacidad order by capacidad), '[]'::jsonb)
                      from privado.nexo_fase5_permisos where auth_id = v_auth and activo),
      'personal', (select jsonb_build_object('perfil', perfil, 'tema', tema)
                    || case when equipo is null then '{}'::jsonb else jsonb_build_object('equipo_fav', equipo) end
                   from privado.nexo_fase5_personal where auth_id = v_auth)
    );
  end if;

  -- El bloqueo serializa la retirada del permiso con la escritura ya iniciada.
  perform 1 from privado.nexo_fase5_permisos
    where auth_id = v_auth and capacidad = p_accion and activo for share;
  if not found then raise exception 'Escritura deshabilitada para esta cuenta.' using errcode = '42501'; end if;

  case p_accion
    when 'perfil_texto' then
      if jsonb_typeof(v_cambio) is distinct from 'object'
        or (v_cambio - array['nombre', 'bio', 'frase']) <> '{}'::jsonb
        or jsonb_typeof(v_cambio->'nombre') is distinct from 'string'
        or char_length(btrim(v_cambio->>'nombre')) not between 2 and 50
        or jsonb_typeof(v_cambio->'bio') is distinct from 'string' or char_length(v_cambio->>'bio') > 140
        or jsonb_typeof(v_cambio->'frase') is distinct from 'string' or char_length(v_cambio->>'frase') > 40 then
        raise exception 'Texto de perfil inválido.' using errcode = '22023';
      end if;
      insert into privado.nexo_fase5_personal(auth_id, perfil)
        values (v_auth, jsonb_set(v_cambio, '{nombre}', to_jsonb(btrim(v_cambio->>'nombre'))))
      on conflict (auth_id) do update set perfil = excluded.perfil, actualizado = now();
    when 'tema' then
      if jsonb_typeof(v_cambio) is distinct from 'object' or v_cambio = '{}'::jsonb
        or octet_length(v_cambio::text) > 8000
        or (v_cambio - array['estilo', 'preset', 'acento', 'modo', 'fondo', 'fuerza', 'letra',
                              'esquinas', 'favs', 'ocultos', 'inicio', 'inicioOcultas']) <> '{}'::jsonb then
        raise exception 'Preferencias inválidas.' using errcode = '22023';
      end if;
      if (v_cambio ? 'estilo' and not coalesce(v_cambio->>'estilo' in ('clasico','libreta','estadio','estampas'), false))
        or (v_cambio ? 'preset' and not coalesce(v_cambio->>'preset' in
          ('original','editorial','estadio','minimal','neon','equipo','clasico','retro','propio'), false))
        or (v_cambio ? 'modo' and not coalesce(v_cambio->>'modo' in ('auto','claro','oscuro'), false))
        or (v_cambio ? 'fuerza' and (jsonb_typeof(v_cambio->'fuerza') <> 'number' or v_cambio->>'fuerza' !~ '^(100|[0-9]{1,2})$'))
        or (v_cambio ? 'letra' and not coalesce(v_cambio->>'letra' in ('chica','normal','grande'), false))
        or (v_cambio ? 'esquinas' and not coalesce(v_cambio->>'esquinas' in ('redondas','cuadradas'), false))
        or (v_cambio ? 'acento' and v_cambio->'acento' <> 'null'::jsonb and v_cambio->>'acento' !~ '^#[0-9a-fA-F]{6}$')
        or (v_cambio ? 'fondo' and (jsonb_typeof(v_cambio->'fondo') <> 'object'
          or not coalesce(v_cambio->'fondo'->>'tipo' in ('ninguno','degradado','club','escudo','galeria'), false)
          or ((v_cambio->'fondo') - array['tipo','foto','nombre','credito']) <> '{}'::jsonb
          or ((v_cambio->'fondo') ? 'foto' and not coalesce(v_cambio->'fondo'->>'foto' ~ '^https://(upload\.wikimedia\.org|([a-z0-9-]+\.)?espncdn\.com)/[a-zA-Z0-9./_%?=&~:+@,()-]+$', false))))
        or (v_cambio ? 'favs' and jsonb_typeof(v_cambio->'favs') <> 'array')
        or (v_cambio ? 'ocultos' and jsonb_typeof(v_cambio->'ocultos') <> 'array')
        or (v_cambio ? 'inicio' and jsonb_typeof(v_cambio->'inicio') not in ('array','null'))
        or (v_cambio ? 'inicioOcultas' and jsonb_typeof(v_cambio->'inicioOcultas') <> 'array') then
        raise exception 'Preferencias inválidas.' using errcode = '22023';
      end if;
      for v_lista in select value from jsonb_each(v_cambio)
        where key in ('favs','ocultos','inicio','inicioOcultas') and jsonb_typeof(value) = 'array'
      loop
        if jsonb_array_length(v_lista) > 60 or exists (
          select from jsonb_array_elements(v_lista) as e(value)
          where jsonb_typeof(e.value) <> 'string' or (e.value #>> '{}') !~ '^[a-z][a-z0-9_-]{0,29}$'
        ) then raise exception 'Lista de preferencias inválida.' using errcode = '22023'; end if;
      end loop;
      insert into privado.nexo_fase5_personal as p(auth_id, tema) values (v_auth, v_cambio)
      on conflict (auth_id) do update set tema = p.tema || excluded.tema, actualizado = now();
    when 'fav' then
      v_equipo := v_cambio;
      if v_equipo is null or (v_equipo <> 'null'::jsonb and (
        jsonb_typeof(v_equipo) <> 'object' or octet_length(v_equipo::text) > 4096
        or not coalesce(v_equipo->>'k' ~ '^[0-9]{1,3}\.[0-9]{1,16}$', false)
        or not coalesce(v_equipo->>'id' = split_part(v_equipo->>'k', '.', 2), false)
        or not coalesce(v_equipo->>'ruta' ~ '^[a-z0-9.-]+/[a-z0-9.-]+$', false)
        or not coalesce(v_equipo->>'intensidad' in ('poco','mucho'), false)
      )) then raise exception 'Equipo inválido.' using errcode = '22023'; end if;
      insert into privado.nexo_fase5_personal(auth_id, equipo) values (v_auth, v_equipo)
      on conflict (auth_id) do update set equipo = excluded.equipo, actualizado = now();
      return jsonb_build_object('equipo_fav', v_equipo);
    else
      raise exception 'Operación personal desconocida.' using errcode = '22023';
  end case;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.nexo_fase5_personal(text,jsonb,text) from public, anon, authenticated;
grant execute on function public.nexo_fase5_personal(text,jsonb,text) to service_role;
notify pgrst, 'reload schema';

commit;
