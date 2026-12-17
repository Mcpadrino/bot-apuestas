-- Comparación de privilegios tras el ensayo de consolidación.
with elevadas(rol, dominio, capacidad) as (
  values
    ('moderador','personal_social','social_moderar'),
    ('administrador','administracion','invitar'),
    ('propietario','personal_social','social_moderar'),
    ('propietario','administracion','invitar')
)
select r.rol,o.dominio,o.capacidad
from (values ('miembro'),('moderador'),('administrador'),('propietario')) r(rol)
cross join privado.nexo_capacidades_miembro o
union all
select rol,dominio,capacidad from elevadas
order by rol,dominio,capacidad;
