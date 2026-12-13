begin;

create function privado.nexo_progol_despachar(p_prueba boolean default false)
returns bigint language plpgsql set search_path='' as $$
declare clave text;
begin
  if not p_prueba and (
    not exists(select from privado.nexo_progol_control where unico and activo for share)
    or not exists(select from cron.job where jobname='progol' and not active)
  ) then
    raise exception 'El corte de Progol no está activo.' using errcode='42501';
  end if;
  select valor into strict clave from privado.secretos where nombre='github';
  return net.http_post(
    url := 'https://api.github.com/repos/Mcpadrino/bot-apuestas/actions/workflows/progol.yml/dispatches',
    body := jsonb_build_object('ref','nexo/progol-operacion','inputs',jsonb_build_object('prueba',p_prueba::text)),
    headers := jsonb_build_object('Authorization','Bearer '||clave,'Accept','application/vnd.github+json',
      'User-Agent','nexo-progol','X-GitHub-Api-Version','2022-11-28','Content-Type','application/json')
  );
end $$;
revoke execute on function privado.nexo_progol_despachar(boolean) from public,anon,authenticated,service_role;

do $$
declare antiguo cron.job;
declare nuevo bigint;
begin
  select * into strict antiguo from cron.job where jobname='progol' and active;
  nuevo := cron.schedule('nexo-progol-operativo',antiguo.schedule,'select privado.nexo_progol_despachar()');
  perform cron.alter_job(nuevo,active:=false);
end $$;

commit;
