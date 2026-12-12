begin;

create table privado.nexo_fase8_interaccion_permisos (
  titular uuid references privado.nexo_v1_cuentas(auth_id),
  capacidad text check (capacidad in ('leer','publicar','archivar','reaccionar')),
  activo boolean not null default false,
  primary key (titular,capacidad)
);
create table privado.nexo_fase8_historias (
  id uuid primary key,
  autor uuid not null references privado.social_perfiles(auth_id),
  texto text not null check (char_length(btrim(texto)) between 1 and 300),
  visibilidad text not null check (visibilidad in ('privada','seguidores')),
  creada timestamptz not null default now(),
  archivada boolean not null default false
);
create index nexo_fase8_historias_vigentes on privado.nexo_fase8_historias (creada desc,id) where not archivada;
create index nexo_fase8_historias_autor on privado.nexo_fase8_historias (autor,creada desc);
create table privado.nexo_fase8_reacciones (
  publicacion uuid references privado.nexo_fase5_publicaciones(id),
  autor uuid references privado.social_perfiles(auth_id),
  activa boolean not null,
  primary key (publicacion,autor)
);
alter table privado.nexo_fase8_interaccion_permisos enable row level security;
alter table privado.nexo_fase8_historias enable row level security;
alter table privado.nexo_fase8_reacciones enable row level security;
revoke all on privado.nexo_fase8_interaccion_permisos,privado.nexo_fase8_historias,privado.nexo_fase8_reacciones
  from public,anon,authenticated,service_role;

create function public.nexo_fase8_interacciones(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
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

revoke execute on function public.nexo_fase8_interacciones(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_fase8_interacciones(text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
