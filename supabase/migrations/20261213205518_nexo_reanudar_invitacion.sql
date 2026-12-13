begin;

create function public.nexo_reanudar_invitacion(p_accion text,p_datos jsonb,p_respaldo text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  intento_v uuid := (p_datos->>'intento')::uuid;
  correo_v text := lower(btrim(p_datos->>'email'));
  cuenta uuid;
  invitacion uuid;
begin
  perform privado.nexo_v1_comprobar(p_respaldo);
  if p_accion is distinct from 'reanudar' or intento_v is null or correo_v is null then return false; end if;
  begin
    select id into strict cuenta from auth.users
      where lower(email)=correo_v and invited_at is not null
        and email_confirmed_at is not null and deleted_at is null for update;
  exception when no_data_found or too_many_rows then
    return false;
  end;
  if exists(select from privado.nexo_v1_cuentas where auth_id=cuenta)
    or exists(select from privado.nexo_beta_invitados where auth_id=cuenta) then return false; end if;
  select id into invitacion from privado.nexo_beta_invitaciones i
    where i.intento=intento_v and i.reservado>now()-interval '3 minutes'
      and i.correo_hash=encode(extensions.digest(correo_v,'sha256'),'hex')
      and i.vence>now() and i.revocada is null and i.utilizada is null
      and (i.preparada is null or i.preparada=cuenta)
      and exists(select from privado.nexo_beta_invitadores j where j.auth_id=i.autor and j.activo)
    for update;
  if not found then return false; end if;
  if exists(select from privado.nexo_beta_invitaciones
      where preparada=cuenta and id<>invitacion and revocada is null and utilizada is null and vence>now()) then
    return false;
  end if;
  update privado.nexo_beta_invitaciones set revocada=now()
    where preparada=cuenta and id<>invitacion and revocada is null and utilizada is null and vence<=now();
  update privado.nexo_beta_invitaciones set preparada=cuenta where id=invitacion;
  return true;
end $$;
revoke execute on function public.nexo_reanudar_invitacion(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.nexo_reanudar_invitacion(text,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
