begin;
-- Pausa de escrituras. Conserva contenido, relaciones, lecturas y decisiones.
update privado.nexo_fase5_permisos set activo=false
 where activo and (capacidad like 'social\_%' or capacidad in (
   'publicar_permanente','editar_publicacion','archivar_publicacion','comentar','archivar_comentario'
 ));
commit;
