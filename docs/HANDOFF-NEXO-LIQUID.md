# Handoff para Nexo Liquid

El primer tramo de Fase 5 separa los permisos, la validación y la persistencia de los cambios personales en `telegram/lib/personal.js` y en el esquema privado de Nexo. `telegram/app/personal-settings.js` calcula el parche del tema. `telegram/app/main.js` coordina la sesión, el formulario existente y los estados de guardado. El shell de Fase 3 mantiene su identidad y los cinco destinos.

## Contratos para el diseño

- Conservar los IDs del formulario de perfil y el estado `capacidades_personales`, o ajustar conjuntamente los puntos de montaje. Los estados privados se determinan en la API y PostgreSQL.
- Conservar los controles `pf-cam-av`, `pf-cam-portada`, el recorte y el estado accesible `pf-medios-estado`. Cada control requiere su capacidad. Las fotos nuevas del propietario llegan mediante `perfil_ver`; la publicación del avatar a otras personas tendrá su propio contrato de visibilidad.
- Conservar `campana`, `campana-n`, `bj-leer` y `bj-estado`. La bandeja presenta el número devuelto por la API, la forma abreviada `99+` y el número completo en su etiqueta accesible. Mostrar «Marcar todo leído» en la transición solo cuando `permisos` lo autoriza. Mantener el historial visible al marcar y presentar cualquier error de guardado.
- Las publicaciones permanentes se montan desde `app/permanent-posts.js` en `#publicaciones-nexo`. El renderizador conserva texto plano, los permisos por acción y el cursor completo. Mantener «Solo yo» como selección inicial y los estados de lista vacía, conflicto al editar, carga y reintento. Los IDs `nx-posts-*` conectan el marcado a este módulo.
- `app/post-comments.js` monta comentarios y respuestas bajo cada publicación cuando el servidor anuncia la función. Conservar la apertura accesible del hilo, la carga diferida, los formularios independientes y el tratamiento del contenido como texto plano.
- Mantener una entrada a los datos propios y otra a los ajustes. El próximo diseño puede promover la vista social a pantalla principal cuando existan las relaciones, publicaciones propias y controles de visibilidad.
- El objeto de tema y sus valores mantienen compatibilidad con los estilos existentes. Las futuras transparencias pueden mapearse a nuevos tokens de CSS. Un campo sincronizado adicional necesita validación y pruebas en cliente, API y base.
- Mantener la navegación y el destino activo durante transiciones y menús superpuestos. Las capas flotantes deben conservar foco, etiquetas accesibles y alternativas con movimiento reducido.
- Usar los componentes y variables de `NEXO-DESIGN-SYSTEM.md`. El feed futuro puede renderizar por módulos sobre datos normalizados, sin mover la validación ni la autorización al renderizador.
- Cada cambio del shell que introduzca módulos debe añadirlos al precaché del service worker y mantener la red como fuente de las solicitudes privadas.

Los detalles de permisos, campos y estados HTTP están en [Contratos sociales](CONTRATOS-SOCIALES.md). El rediseño Liquid se puede construir después sobre los contratos de perfil, feed y configuración sin cambiar de framework.

Volver a ejecutar `npm test` desde `telegram/` y `python -m unittest laboratorio.test_evaluar` desde la raíz. Las pruebas de Playwright cubren los flujos móviles de perfil, personalización, avisos, publicaciones, comentarios y actualización de PWA. En la base compartida solo están activos los siete permisos aprobados de la cuenta propietaria. Publicaciones y comentarios se prueban con cuentas ficticias.
