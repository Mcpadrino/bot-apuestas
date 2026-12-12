begin;
update privado.nexo_fase5_permisos set activo = false
 where capacidad in ('publicar_permanente', 'editar_publicacion', 'archivar_publicacion') and activo;
commit;
