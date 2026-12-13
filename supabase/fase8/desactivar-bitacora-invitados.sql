begin;
-- Pausa únicamente a los invitados. Conserva sus permisos ordinarios y registros.
update privado.nexo_beta_bitacora_permisos set activo=false where activo;
commit;
