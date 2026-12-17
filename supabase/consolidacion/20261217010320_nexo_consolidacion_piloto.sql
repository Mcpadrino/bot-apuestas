-- Ensayo tras 20261213163000. No habilita el piloto ni modifica altas previas.
begin;

create view privado.nexo_capacidades_miembro as
with ordinarias(dominio, capacidad) as (
  values
    ('personal_social','perfil_texto'),
    ('personal_social','tema'),
    ('personal_social','fav'),
    ('personal_social','avatar'),
    ('personal_social','portada'),
    ('personal_social','publicar_permanente'),
    ('personal_social','editar_publicacion'),
    ('personal_social','archivar_publicacion'),
    ('personal_social','comentar'),
    ('personal_social','archivar_comentario'),
    ('personal_social','social_perfil'),
    ('personal_social','social_seguir'),
    ('personal_social','social_solicitudes'),
    ('personal_social','social_guardar'),
    ('personal_social','social_bloquear'),
    ('personal_social','social_reportar'),
    ('personal_social','bandeja_leer'),
    ('personal_social','bandeja_leer_todo'),
    ('bitacora','leer'),
    ('bitacora','crear'),
    ('bitacora','editar'),
    ('bitacora','resultados'),
    ('bitacora','archivar'),
    ('bitacora','movimientos'),
    ('interacciones','leer'),
    ('interacciones','publicar'),
    ('interacciones','archivar'),
    ('interacciones','reaccionar'),
    ('avisos','push')
)
select dominio,capacidad from ordinarias;
revoke all on privado.nexo_capacidades_miembro from public,anon,authenticated,service_role;

-- La identidad existente y la invitada deben ser mutuamente excluyentes.
create view privado.nexo_identidades as
with origen as (
  select v.auth_id, 'historica' as fuente, u.activo as habilitada
  from privado.nexo_v1_cuentas v join public.usuarios u on u.chat_id=v.usuario
  union all
  select auth_id, 'invitada', suspendida is null from privado.nexo_beta_invitados
)
select o.auth_id, min(o.fuente) as fuente,
  coalesce(count(*)=1 and bool_and(o.habilitada and a.email_confirmed_at is not null and a.deleted_at is null),false) as habilitada
from origen o join auth.users a on a.id=o.auth_id group by o.auth_id;
revoke all on privado.nexo_identidades from public,anon,authenticated,service_role;

-- Mantener la función anterior para poder restaurar el disparador de forma atómica.
create function privado.nexo_alta_miembro() returns trigger language plpgsql set search_path='' as $$
declare c privado.nexo_beta_piloto_control;
begin
  select * into strict c from privado.nexo_beta_piloto_control where unico for update;
  if not exists (select from privado.nexo_identidades
                 where auth_id=new.auth_id and fuente='invitada' and habilitada) then
    raise exception 'Identidad invitada no disponible.' using errcode='42501';
  end if;
  if (select count(*) from privado.nexo_beta_invitados)>c.limite then
    raise exception 'Cupo del piloto completo.' using errcode='42501';
  end if;
  if c.altas_sociales then
    insert into privado.nexo_beta_red_permisos values(new.auth_id,true);
    -- Los tres ajustes personales ya los ofrece la API de invitados.
    insert into privado.nexo_fase5_permisos(auth_id,capacidad,activo)
      select new.auth_id,capacidad,true from privado.nexo_capacidades_miembro
        where dominio='personal_social' and capacidad not in ('perfil_texto','tema','fav','social_moderar');
    insert into privado.nexo_fase8_interaccion_permisos(titular,capacidad,activo)
      select new.auth_id,capacidad,true from privado.nexo_capacidades_miembro where dominio='interacciones';
    insert into privado.nexo_fase8_push_cuentas(titular,activo)
      select new.auth_id,true from privado.nexo_capacidades_miembro where dominio='avisos' and capacidad='push';
  end if;
  if c.altas_bitacora then
    insert into privado.nexo_beta_bitacora_permisos values(new.auth_id,true);
    insert into privado.nexo_fase8_bitacora_permisos(titular,capacidad,activo)
      select new.auth_id,capacidad,true from privado.nexo_capacidades_miembro where dominio='bitacora';
  end if;
  return new;
end $$;
revoke execute on function privado.nexo_alta_miembro() from public,anon,authenticated,service_role;
create or replace trigger nexo_beta_invitado_permisos after insert on privado.nexo_beta_invitados
  for each row execute function privado.nexo_alta_miembro();
commit;
