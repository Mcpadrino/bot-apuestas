begin;
update privado.nexo_fase5_permisos set activo = false
 where capacidad in ('bandeja_leer', 'bandeja_leer_todo') and activo;
commit;
