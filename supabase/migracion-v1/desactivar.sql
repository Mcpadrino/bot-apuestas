-- Reversión no destructiva de la consulta Nexo. No modifica sesiones de V1.
begin;
update privado.nexo_v1_control set activo = false where unico;
update privado.nexo_v1_sesiones set expira = now() where expira > now();
commit;
