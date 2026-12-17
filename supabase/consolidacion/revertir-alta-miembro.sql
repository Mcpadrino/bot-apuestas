-- Restaura el contrato de 20261213163000. Conserva las concesiones existentes.
begin;
create or replace trigger nexo_beta_invitado_permisos after insert on privado.nexo_beta_invitados
  for each row execute function privado.nexo_piloto_alta();
drop function privado.nexo_alta_miembro();
drop view privado.nexo_identidades;
drop view privado.nexo_capacidades_miembro;
commit;
