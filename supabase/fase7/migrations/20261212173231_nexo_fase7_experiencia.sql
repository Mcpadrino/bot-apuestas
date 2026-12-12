begin;

create table privado.nexo_fase7_experiencia (
  auth_id uuid primary key references privado.nexo_v1_cuentas(auth_id),
  valor jsonb not null check (jsonb_typeof(valor)='object' and octet_length(valor::text) <= 800),
  actualizado timestamptz not null default now()
);
alter table privado.nexo_fase7_experiencia enable row level security;
revoke all on privado.nexo_fase7_experiencia from public,anon,authenticated,service_role;

create function public.nexo_fase7_experiencia(p_accion text,p_datos jsonb,p_respaldo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := privado.social_actor(p_datos,p_respaldo);
  experiencia jsonb := p_datos->'experiencia';
  nivel text := experiencia->>'nivel';
  efectos jsonb := experiencia->'fx';
  campos constant text[] := array['v','experiencia','origen','ambiente','material','nivel','fx'];
  fx constant text[] := array['transparencia','desenfoque','animaciones','iluminacion'];
begin
  if p_accion='leer' then
    return jsonb_build_object('experiencia_visual', (select valor from privado.nexo_fase7_experiencia where auth_id=actor));
  end if;
  if p_accion is distinct from 'guardar' then raise exception 'Operación inválida.' using errcode='22023'; end if;
  perform privado.social_permiso(actor,'tema');
  if jsonb_typeof(experiencia) is distinct from 'object' or not experiencia ?& campos or experiencia-campos<>'{}'::jsonb
     or experiencia->'v' <> '2'::jsonb or experiencia->>'origen' is distinct from 'usuario'
     or not coalesce(experiencia->>'experiencia' in ('liquid','obsidian','nexo-editorial','atmosphere','propia'),false)
     or not coalesce(experiencia->'ambiente'='null'::jsonb or experiencia->>'ambiente' in ('off','sutil','equilibrada','inmersiva'),false)
     or not coalesce(experiencia->>'material' in ('auto','liquid','solido'),false) then
    raise exception 'Experiencia inválida.' using errcode='22023';
  end if;
  if nivel is null then
    if experiencia->'nivel'<>'null'::jsonb or efectos<>'null'::jsonb then raise exception 'Efectos inválidos.' using errcode='22023'; end if;
  elsif nivel not in ('ligero','equilibrado','completo','medida') or jsonb_typeof(efectos) is distinct from 'object'
    or not efectos ?& fx or efectos-fx<>'{}'::jsonb
    or exists (select from jsonb_each(efectos) j where jsonb_typeof(j.value)<>'boolean')
    or (nivel<>'medida' and exists (select from jsonb_each_text(efectos) j where j.value::boolean<>(nivel<>'ligero'))) then
    raise exception 'Efectos inválidos.' using errcode='22023';
  end if;
  insert into privado.nexo_fase7_experiencia(auth_id,valor) values(actor,experiencia)
    on conflict(auth_id) do update set valor=excluded.valor,actualizado=now();
  return jsonb_build_object('experiencia_visual',experiencia);
end $$;

revoke execute on function public.nexo_fase7_experiencia(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_fase7_experiencia(text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
