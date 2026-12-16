-- Diagnóstico de consolidación. Salida agregada, sin correos, UUID ni valores de sesión.
with identidades as (
  select c.auth_id,'historica' as origen,u.activo as activa
    from privado.nexo_v1_cuentas c join public.usuarios u on u.chat_id=c.usuario
  union all
  select i.auth_id,'invitada',i.suspendida is null
    from privado.nexo_beta_invitados i
), estado as (
  select i.auth_id,i.origen,
    coalesce(i.activa and a.email_confirmed_at is not null and a.deleted_at is null,false) puede_entrar
  from identidades i left join auth.users a on a.id=i.auth_id
), permisos as (
  select auth_id,'personal_social' as dominio,capacidad from privado.nexo_fase5_permisos where activo
  union all select titular,'bitacora',capacidad from privado.nexo_fase8_bitacora_permisos where activo
  union all select titular,'interacciones',capacidad from privado.nexo_fase8_interaccion_permisos where activo
  union all select titular,'avisos','push' from privado.nexo_fase8_push_cuentas where activo
  union all select auth_id,'administracion','invitar' from privado.nexo_beta_invitadores where activo
), resumen_permiso as (
  select dominio,capacidad,count(*) as asignaciones from permisos group by dominio,capacidad
), legados as (
  select n.nspname as esquema,p.proname as nombre,pg_get_function_identity_arguments(p.oid) as firma,
    has_function_privilege('authenticated',p.oid,'EXECUTE') as permite_auth
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prosecdef and has_function_privilege('anon',p.oid,'EXECUTE')
)
select jsonb_build_object(
  'vinculos_historicos',(select count(*) from estado where origen='historica'),
  'identidades_invitadas',(select count(*) from estado where origen='invitada'),
  'invitadas_con_acceso',(select count(*) from estado where origen='invitada' and puede_entrar),
  'uuid_en_dos_origenes',(select count(*) from (select auth_id from estado group by auth_id having count(*)>1) colisiones),
  'permisos_sin_identidad',(select count(*) from permisos p where not exists(select from estado e where e.auth_id=p.auth_id)),
  'permisos_en_cuentas_no_activas',(select count(*) from permisos p
    where exists(select from estado e where e.auth_id=p.auth_id)
      and not exists(select from estado e where e.auth_id=p.auth_id and e.puede_entrar)),
  'invitados_con_privilegios_elevados',(select count(distinct p.auth_id) from permisos p
    where (p.dominio='administracion' or p.capacidad='social_moderar')
      and exists(select from estado e where e.auth_id=p.auth_id and e.origen='invitada')),
  'capacidades',(select coalesce(jsonb_agg(to_jsonb(r) order by dominio,capacidad),'[]'::jsonb) from resumen_permiso r),
  'rpc_anon',(select coalesce(jsonb_agg(to_jsonb(l) order by nombre,firma),'[]'::jsonb) from legados l)
) as value;
