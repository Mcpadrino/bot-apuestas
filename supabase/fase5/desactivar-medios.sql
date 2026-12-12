begin;
update privado.nexo_fase5_permisos
  set activo = false
  where activo and capacidad in ('avatar', 'portada');
commit;
