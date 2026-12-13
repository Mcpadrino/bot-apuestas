begin;
update privado.nexo_beta_piloto_control
  set altas_sociales=false,altas_bitacora=false where unico;
update privado.nexo_beta_red_permisos set activo=false where activo;
update privado.nexo_beta_bitacora_permisos set activo=false where activo;
update privado.nexo_fase8_push_cuentas p set activo=false
  where p.activo and exists(select from privado.nexo_beta_invitados i where i.auth_id=p.titular);
commit;
