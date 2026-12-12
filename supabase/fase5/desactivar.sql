-- Conserva los cambios personales y las sesiones históricas. Retira las capacidades de escritura.
begin;
update privado.nexo_fase5_permisos set activo = false where activo;
commit;
