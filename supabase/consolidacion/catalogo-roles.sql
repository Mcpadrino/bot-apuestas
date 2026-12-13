-- Borrador de catálogo de roles. Consulta declarativa, sin concesiones ni migración.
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
), elevadas(rol, dominio, capacidad) as (
  values
    ('moderador','personal_social','social_moderar'),
    ('administrador','administracion','invitar'),
    ('propietario','personal_social','social_moderar'),
    ('propietario','administracion','invitar')
)
select r.rol,o.dominio,o.capacidad
from (values ('miembro'),('moderador'),('administrador'),('propietario')) r(rol)
cross join ordinarias o
union all
select rol,dominio,capacidad from elevadas
order by rol,dominio,capacidad;
