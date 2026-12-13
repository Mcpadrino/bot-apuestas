begin;
do $$
declare original bigint;
declare alternativo bigint;
begin
  select jobid into strict original from cron.job where jobname='progol';
  select jobid into strict alternativo from cron.job where jobname='nexo-progol-operativo';
  perform cron.alter_job(alternativo,active:=false);
  update privado.nexo_progol_control set activo=false where unico;
  perform cron.alter_job(original,active:=true);
end $$;
commit;
