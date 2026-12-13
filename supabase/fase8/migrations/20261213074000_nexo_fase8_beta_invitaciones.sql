begin;

create table privado.nexo_beta_invitadores (
  auth_id uuid primary key references auth.users(id),
  activo boolean not null default false
);
create table privado.nexo_beta_invitaciones (
  id uuid primary key default gen_random_uuid(),
  codigo_hash text not null unique,
  correo_hash text not null,
  autor uuid not null references privado.nexo_beta_invitadores(auth_id),
  creada timestamptz not null default now(),
  vence timestamptz not null,
  revocada timestamptz,
  utilizada timestamptz,
  intento uuid,
  reservado timestamptz,
  preparada uuid references auth.users(id)
);
create index nexo_beta_invitaciones_autor_fecha on privado.nexo_beta_invitaciones(autor,creada);
create unique index nexo_beta_invitaciones_preparada on privado.nexo_beta_invitaciones(preparada)
  where preparada is not null and revocada is null and utilizada is null;
create table privado.nexo_beta_invitados (
  auth_id uuid primary key references auth.users(id),
  invitacion uuid not null unique references privado.nexo_beta_invitaciones(id),
  creada timestamptz not null default now(),
  suspendida timestamptz,
  bienvenida boolean not null default false,
  perfil jsonb not null default '{}',
  tema jsonb not null default '{}',
  equipo jsonb,
  experiencia jsonb,
  privado boolean not null default true
);
create table privado.nexo_beta_sesiones (
  hash text primary key,
  auth_id uuid not null references privado.nexo_beta_invitados(auth_id),
  vence timestamptz not null
);
create index nexo_beta_sesiones_titular on privado.nexo_beta_sesiones(auth_id);
create table privado.nexo_beta_auditoria (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null references privado.nexo_beta_invitadores(auth_id),
  accion text not null check (accion in ('crear','revocar','suspender','reactivar')),
  objetivo uuid not null,
  fecha timestamptz not null default now()
);
alter table privado.nexo_beta_invitadores enable row level security;
alter table privado.nexo_beta_invitaciones enable row level security;
alter table privado.nexo_beta_invitados enable row level security;
alter table privado.nexo_beta_sesiones enable row level security;
alter table privado.nexo_beta_auditoria enable row level security;
revoke all on privado.nexo_beta_invitadores,privado.nexo_beta_invitaciones,privado.nexo_beta_invitados,
  privado.nexo_beta_sesiones,privado.nexo_beta_auditoria from public,anon,authenticated,service_role;

create function public.nexo_fase8_invitados(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  objetivo uuid := (p_datos->>'id')::uuid;
  huella text := encode(extensions.digest(coalesce(p_datos->>'token',''),'sha256'),'hex');
  hash_correo text := encode(extensions.digest(lower(btrim(coalesce(p_datos->>'email',''))),'sha256'),'hex');
  codigo text;
  dias integer;
  actor uuid;
  invitacion privado.nexo_beta_invitaciones;
  perfil_v jsonb;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if p_accion in ('administracion','crear','revocar','suspender','reactivar') then
    actor := privado.social_actor(p_datos,p_respaldo);
    if not exists(select from privado.nexo_beta_invitadores a where a.auth_id=actor and a.activo for update) then
      return null;
    end if;
    if p_accion='administracion' then
      return jsonb_build_object('invitaciones',(
        select coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) from (
          select id,creada,vence,revocada,utilizada from privado.nexo_beta_invitaciones order by creada desc limit 50
        ) i
      ),'cuentas',(
        select coalesce(jsonb_agg(to_jsonb(g)),'[]'::jsonb) from (
          select auth_id as id,perfil->>'nombre' as nombre,creada,suspendida,bienvenida
          from privado.nexo_beta_invitados order by creada desc limit 50
        ) g
      ));
    elsif p_accion='crear' then
      dias := (p_datos->>'dias')::integer;
      if dias is null or dias not between 1 and 7 or not coalesce(
        char_length(p_datos->>'email')<=254 and p_datos->>'email' ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$',false) then
        raise exception 'Invitación inválida.' using errcode='22023';
      end if;
      if (select count(*) from privado.nexo_beta_invitaciones where autor=actor and creada>now()-interval '1 day')>=15 then
        return '{"limite":true}'::jsonb;
      end if;
      codigo := upper(encode(extensions.gen_random_bytes(16),'hex'));
      insert into privado.nexo_beta_invitaciones(codigo_hash,correo_hash,autor,vence)
      values(encode(extensions.digest(codigo,'sha256'),'hex'),hash_correo,actor,now()+make_interval(days=>dias))
      returning id into objetivo;
    elsif p_accion='revocar' then
      update privado.nexo_beta_invitaciones set revocada=now()
        where id=objetivo and revocada is null and utilizada is null;
      if not found then return null; end if;
    else
      update privado.nexo_beta_invitados set suspendida=case when p_accion='suspender' then now() end
        where auth_id=objetivo and (suspendida is null)=(p_accion='suspender');
      if not found then return null; end if;
      if p_accion='suspender' then delete from privado.nexo_beta_sesiones where auth_id=objetivo; end if;
    end if;
    insert into privado.nexo_beta_auditoria(actor,accion,objetivo) values(actor,p_accion,objetivo);
    return jsonb_build_object('ok',true,'id',objetivo,'codigo',codigo);
  elsif p_accion='reservar' then
    codigo := p_datos->>'codigo';
    if codigo is null or codigo !~ '^[A-F0-9]{32}$' then return null; end if;
    select * into invitacion from privado.nexo_beta_invitaciones i
      where i.codigo_hash=encode(extensions.digest(codigo,'sha256'),'hex') and i.correo_hash=hash_correo
        and i.vence>now() and i.revocada is null and i.utilizada is null
        and exists(select from privado.nexo_beta_invitadores a where a.auth_id=i.autor and a.activo)
        and (i.reservado is null or i.reservado<now()-interval '3 minutes')
        order by creada limit 1 for update;
    if not found then return null; end if;
    objetivo := gen_random_uuid();
    update privado.nexo_beta_invitaciones set reservado=now(),intento=objetivo where id=invitacion.id;
    return to_jsonb(objetivo);
  elsif p_accion='preparar' then
    update privado.nexo_beta_invitaciones i set preparada=objetivo
      where i.intento=(p_datos->>'intento')::uuid and i.vence>now() and i.revocada is null and i.utilizada is null
        and exists(select from privado.nexo_beta_invitadores a where a.auth_id=i.autor and a.activo)
        and (i.preparada is null or i.preparada=objetivo)
        and exists(select from auth.users a where a.id=objetivo and a.invited_at is not null and a.deleted_at is null
          and encode(extensions.digest(lower(a.email),'sha256'),'hex')=i.correo_hash)
        and not exists(select from privado.nexo_v1_cuentas c where c.auth_id=objetivo)
        and not exists(select from privado.nexo_beta_invitados g where g.auth_id=objetivo);
    return to_jsonb(found);
  elsif p_accion in ('comprobar_alta','activar','sesion') then
    if p_accion<>'sesion' then
      select i.* into invitacion from privado.nexo_beta_invitaciones i
        join auth.users a on a.id=i.preparada and a.deleted_at is null and a.email_confirmed_at is not null
        where i.preparada=objetivo and i.revocada is null and i.vence>now() and i.utilizada is null
          and exists(select from privado.nexo_beta_invitadores p where p.auth_id=i.autor and p.activo)
          and encode(extensions.digest(lower(a.email),'sha256'),'hex')=i.correo_hash
          and not exists(select from privado.nexo_v1_cuentas c where c.auth_id=objetivo)
        for update of i;
      if not found then return null; end if;
      if p_accion='comprobar_alta' then return 'true'::jsonb; end if;
      insert into privado.nexo_beta_invitados(auth_id,invitacion) values(objetivo,invitacion.id);
      update privado.nexo_beta_invitaciones set utilizada=now() where id=invitacion.id;
    end if;
    if not exists(select from privado.nexo_beta_invitados g join auth.users a on a.id=g.auth_id
      where g.auth_id=objetivo and g.suspendida is null and a.deleted_at is null and a.email_confirmed_at is not null for share of g) then
      return null;
    end if;
    codigo := encode(extensions.gen_random_bytes(32),'hex');
    insert into privado.nexo_beta_sesiones(hash,auth_id,vence)
      values(encode(extensions.digest(codigo,'sha256'),'hex'),objetivo,now()+interval '7 days');
    return jsonb_build_object('token',codigo);
  elsif p_accion='revocar_sesiones' then
    delete from privado.nexo_beta_sesiones where auth_id=objetivo;
    return 'true'::jsonb;
  elsif p_accion='salir' then
    delete from privado.nexo_beta_sesiones where hash=huella;
    return 'true'::jsonb;
  end if;

  select s.auth_id into actor from privado.nexo_beta_sesiones s
    join auth.users a on a.id=s.auth_id and a.deleted_at is null and a.email_confirmed_at is not null
    join privado.nexo_beta_invitados g on g.auth_id=s.auth_id and g.suspendida is null
    where s.hash=huella and s.vence>now();
  if not found then return null; end if;
  if p_accion='correo' then return (select to_jsonb(a.email) from auth.users a where a.id=actor); end if;
  if p_accion='perfil' then
    return (select perfil || jsonb_build_object('invitado',true,'bienvenida',bienvenida,
      'tema',tema,'equipo_fav',equipo,'experiencia_visual',experiencia,'privado',privado)
      from privado.nexo_beta_invitados where auth_id=actor);
  end if;
  perfil_v := p_datos->'valor';
  if octet_length(coalesce(perfil_v::text,''))>10000 then raise exception 'Preferencias inválidas.' using errcode='22023'; end if;
  if p_accion='perfil_texto' and jsonb_typeof(perfil_v)='object'
    and char_length(btrim(perfil_v->>'nombre')) between 2 and 50 then
    update privado.nexo_beta_invitados set perfil=perfil_v where auth_id=actor and suspendida is null;
  elsif p_accion='tema' and jsonb_typeof(perfil_v)='object' then
    update privado.nexo_beta_invitados set tema=tema||perfil_v where auth_id=actor and suspendida is null;
  elsif p_accion='fav' and (perfil_v='null'::jsonb or jsonb_typeof(perfil_v)='object') then
    update privado.nexo_beta_invitados set equipo=nullif(perfil_v,'null'::jsonb) where auth_id=actor and suspendida is null;
    return jsonb_build_object('equipo_fav',perfil_v);
  elsif p_accion='experiencia' and jsonb_typeof(perfil_v)='object' then
    update privado.nexo_beta_invitados set experiencia=perfil_v where auth_id=actor and suspendida is null;
    return jsonb_build_object('experiencia_visual',perfil_v);
  elsif p_accion='bienvenida' and jsonb_typeof(perfil_v->'privado')='boolean'
    and char_length(btrim(perfil_v->>'nombre')) between 2 and 50 then
    update privado.nexo_beta_invitados set perfil=perfil||jsonb_build_object('nombre',perfil_v->>'nombre'),
      privado=(perfil_v->>'privado')::boolean,bienvenida=true where auth_id=actor and suspendida is null;
  else
    raise exception 'Operación de cuenta inválida.' using errcode='22023';
  end if;
  if not found then return null; end if;
  return '{"ok":true}'::jsonb;
end $$;

revoke execute on function public.nexo_fase8_invitados(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_fase8_invitados(text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
