begin;
update privado.nexo_fase5_permisos set activo=false
 where capacidad in ('comentar','archivar_comentario') and activo;
commit;
