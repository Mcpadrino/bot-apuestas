# Nexo Fase 5

La rama `nexo/fase5-social` parte de `8489b44`. La rama remota `nexo/migracion-bitacora-v1` apuntaba al mismo commit al iniciar. El archivo histórico sigue referenciado por `archivo/bitacora-v1`.

## Primer tramo operativo

| Función | Resultado |
| --- | --- |
| Perfil propio | Edición de nombre, frase y biografía. La lectura de perfiles ajenos sigue usando los datos históricos. |
| Personalización | Guarda los cambios por campo en Nexo. Conserva colores, fondos, tipografía, estilos, esquinas, orden y tarjetas ocultas. |
| Equipo favorito | Usa el identificador de ESPN, permite quitar el equipo y conserva la intensidad de color. |
| Control de escrituras | Cada cuenta requiere un permiso por operación. La migración instala el esquema con los permisos cerrados. |
| PWA | El caché del shell incluye el módulo de preferencias. Las respuestas privadas se mantienen fuera del caché. |

Las escrituras del primer tramo residen en tablas privadas de Nexo y las vistas del propietario combinan sus cambios con los datos históricos. Las listas ajenas, los datos económicos, el avatar, la portada y las publicaciones mantienen los contratos previos. El laboratorio y la navegación conservan sus destinos actuales.

## Corte verificado en el Preview

Las pruebas usan dos cuentas ficticias y el esquema histórico en PostgreSQL local embebido. Verifican la separación de cuentas, el bloqueo por permisos, el acceso de solo lectura anterior, los cambios de perfil y tema, y la reversión. Las pruebas de navegador cubren la edición y sincronización en una pantalla de tamaño móvil. El [procedimiento de transición](TRANSICION-OPERATIVA.md) describe el respaldo, la aprobación y la activación del Preview.

El 12 de diciembre de 2026 se aplicó la migración transaccional del primer tramo al proyecto Supabase de Bitácora. Los únicos permisos activos se asignaron a la identidad histórica `luis` y son `perfil_texto`, `tema` y `fav`. Se verificaron 12 tareas Cron, los permisos del esquema y huellas de 11 relaciones históricas y de configuración. El despliegue original de Bitácora y su etiqueta de archivo conservan su referencia.

Dos sesiones independientes de Supabase Auth iniciaron desde el [Preview móvil](https://bot-apuestas-telegram-git-nexo-fase5-social-ambarcake.vercel.app). Cada una guardó la misma preferencia ya visible y recuperó su identidad y su tema. La petición anónima fue rechazada y el identificador de otro usuario enviado en el cuerpo se ignoró. La separación entre dos cuentas distintas se probó en PostgreSQL local con datos ficticios.

## Avatar, portada y avisos

Avatar y portada tienen flujos independientes de carga, recorte y retirada para el perfil propio. Se almacenan como JPEG regenerados en tablas privadas. El laboratorio, los estilos y la navegación utilizan el shell existente.

El marcado de uno o todos los avisos guarda confirmaciones en Nexo. Conserva las filas y el estado histórico de Bitácora, incluso al repetir una solicitud. El botón utiliza permisos de la bandeja y vuelve a consultar el contador después de confirmar. Si el servidor rechaza la operación, la bandeja conserva su estado y muestra el error.

Tras una segunda aprobación se aplicaron las dos migraciones y se añadieron `avatar`, `portada`, `bandeja_leer` y `bandeja_leer_todo` exclusivamente para `luis`. Dos sesiones de prueba comprobaron guardado y lectura en el proyecto compartido. Se revirtieron las imágenes de prueba y las marcas de lectura antes de confirmar el corte. Las huellas históricas y los valores personales previos coincidieron y se mantuvieron las 12 tareas Cron.

## Publicaciones permanentes

El primer tramo admite texto, enlaces HTTPS, edición y archivo por el autor. La visibilidad inicial es privada. El autor puede seleccionar Comunidad para compartir con las cuentas vinculadas del Preview. El feed pagina por fecha e ID, aplica el permiso de visibilidad en PostgreSQL y usa identificadores y versiones para controlar reintentos y ediciones concurrentes. Las publicaciones e historias anteriores conservan su circuito.

Las pruebas locales cubren el flujo móvil de crear, editar y archivar, los límites de frecuencia, la protección de escrituras entre cuentas y la paginación con fechas iguales. La migración y la bandera de publicaciones permanecen pendientes de activación.

## Comentarios y respuestas

Cada publicación permanente admite comentarios y un nivel de respuestas. La base exige que el comentario padre pertenezca a la misma publicación y comprueba su visibilidad al leer, comentar o archivar. El autor del comentario puede archivarlo con su permiso específico. Archivar el padre retira el hilo de la vista y conserva todas sus filas. La escritura permite reintentos y limita la frecuencia. La migración y la bandera de comentarios siguen pendientes de activación.

## Siguientes tramos

1. Revisar escrituras de Bitácora, edición concurrente y propiedad en un tramo separado.
2. Completar fotos, etiquetas deportivas y relaciones sobre las publicaciones permanentes. Mantener el registro cerrado durante la transición.
3. Añadir cursor cronológico, feed de seguidos, guardados y búsqueda. Completar bloqueo, reportes, moderación y preferencias de notificaciones. Los perfiles parten con las cantidades económicas privadas.
4. Transferir las automatizaciones por responsabilidad y probar el cambio de un único escritor. Mantener las integraciones Telegram existentes mientras se verifican sus sustitutos.

La recuperación real por correo depende de configurar la URL y la plantilla de Supabase Auth para el dominio aprobado. Las pruebas controladas de Auth verifican el contrato de recuperación.

## Tramo de relaciones y moderación

Integrado sobre las publicaciones, comentarios y bandeja existentes. Incluye alias, privacidad y búsqueda, seguidores, seguidos, solicitudes, bloqueo, publicaciones guardadas, feed cronológico y de seguidos, reportes, moderación reversible y avisos dentro de la aplicación. Perfil presenta el contenido social antes de Ajustes. Los usuarios ajenos usan el perfil social y el propietario mantiene el acceso a su historial y a la edición ya habilitada.

Verificado con PostgreSQL local, pruebas de la API y Playwright. El Preview de la rama conserva las capacidades históricas aprobadas. Las nuevas migraciones y capacidades sociales esperan autorización. [Contratos](CONTRATOS-SOCIALES.md) · [Transición](TRANSICION-OPERATIVA.md)
