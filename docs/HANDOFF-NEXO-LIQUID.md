# Handoff para Nexo Liquid

El primer tramo de Fase 5 separa los permisos, la validación y la persistencia de los cambios personales en `telegram/lib/personal.js` y en el esquema privado de Nexo. `telegram/app/personal-settings.js` calcula el parche del tema. `telegram/app/main.js` coordina la sesión, el formulario existente y los estados de guardado. El shell de Fase 3 mantiene su identidad y los cinco destinos.

## Contratos para el diseño

- Conservar los IDs del formulario de perfil y el estado `capacidades_personales`, o ajustar conjuntamente los puntos de montaje. Los estados privados se determinan en la API y PostgreSQL.
- Mantener una entrada a los datos propios y otra a los ajustes. El próximo diseño puede promover la vista social a pantalla principal cuando existan las relaciones, publicaciones propias y controles de visibilidad.
- El objeto de tema y sus valores mantienen compatibilidad con los estilos existentes. Las futuras transparencias pueden mapearse a nuevos tokens de CSS. Un campo sincronizado adicional necesita validación y pruebas en cliente, API y base.
- Mantener la navegación y el destino activo durante transiciones y menús superpuestos. Las capas flotantes deben conservar foco, etiquetas accesibles y alternativas con movimiento reducido.
- Usar los componentes y variables de `NEXO-DESIGN-SYSTEM.md`. El feed futuro puede renderizar por módulos sobre datos normalizados, sin mover la validación ni la autorización al renderizador.
- Cada cambio del shell que introduzca módulos debe añadirlos al precaché del service worker y mantener la red como fuente de las solicitudes privadas.

Los detalles de permisos, campos y estados HTTP están en [Contratos sociales](CONTRATOS-SOCIALES.md). El rediseño Liquid se puede construir después sobre los contratos de perfil, feed y configuración sin cambiar de framework.
