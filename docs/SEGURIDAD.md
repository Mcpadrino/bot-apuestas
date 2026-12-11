# Seguridad y entorno aislado

La auditoría enumera los límites de los controles en el esquema revisado. V1 y V2 pueden usar el mismo proyecto Supabase. Las pruebas locales interceptan la frontera HTTP de Supabase, sin credenciales de usuarios reales. Para verificar RLS, permisos y sesiones reales, usar un proyecto Supabase de prueba con cuentas nuevas y VAPID separado.

## Controles de la iteración

- Fotos sin bearer en la URL, sin caché persistente y con autorización previa a cada consulta de API. El cliente revoca object URLs al cambiar la sesión. El feed web oculta el cobro si el autor no eligió compartir el monto.
- Arranque del webhook y de tareas protegidos frente a secretos ausentes, Preview con integraciones privadas deshabilitadas y cabecera `Referrer-Policy: no-referrer`. PWA restringe los destinos de notificación al mismo origen.
- El navegador limpia el parámetro de invitación después de leerlo. El registro opcional por Telegram deja de copiar el código a la notificación administrativa. La invitación inicial todavía puede figurar en infraestructura o historiales previos.
- Un fallo de red en una escritura se muestra al usuario. Reintentos automáticos de acciones de alternancia, registro o publicación podían duplicar efectos. En cierre local, si el servidor no confirmó la revocación, se informa por separado.

## Cambios pendientes antes de ampliar acceso

1. Inventariar ACL con `supabase/revision/accesos.sql`. Cerrar ejecución directa de helpers de saldo cuando se comprueben los consumidores. Separar roles de lectura y escritura, verificar `SECURITY DEFINER`, `search_path`, propiedad y permisos públicos. Ejecutar el índice versionado primero en una copia, fuera de transacción por `CONCURRENTLY`, y revisar con EXPLAIN. Su rollback quita solo ese índice.
2. Definir una frontera de privacidad para muro, historias, publicaciones, usuarios bloqueados y fotos. Revisar la expiración legacy que elimina contenido al leer, campos de cashout en endpoints históricos, imágenes que incluyen montos dentro de la captura, y tarjetas de Push que puedan poner datos privados en query. Añadir límites por cuenta/origen y validación de bytes de imagen, tamaño y procedencia de URLs. Verificar destinos de suscripción Push y evitar que el navegador siga recibiendo avisos de una cuenta tras cerrar sesión.
3. Sacar tokens de localStorage mediante sesión web con renovación y revocación. Antes de adoptar cookies, validar CSRF para escrituras y probar el flujo de invitaciones y destinos desde Push. Mantener CSP y escape de texto como defensas ante XSS. El código legado aún contiene renderers HTML y carga dinámica de módulos externos para ciertas herramientas.
4. Evaluar Supabase Auth para cuentas nuevas y recuperación. Asociar el UUID de Auth a la cuenta histórica solo desde una sesión verificada de Nexo o tras comprobación independiente de identidad. Mantener credenciales V1 durante la migración. Usar email verificado, respuestas uniformes, enlaces de un uso, destinos permitidos y revocación tras recuperación. [Supabase Auth](https://supabase.com/docs/guides/auth/passwords) · [URLs de retorno](https://supabase.com/docs/guides/auth/redirect-urls)
5. Transicionar cron y workflows de forma coordinada. El alta del webhook por query y las rutas de automatización que usan el token de Telegram siguen en compatibilidad. Retirarlas después de migrar sus consumidores y rotar las credenciales. Confirmar que el cron de Melate use una ruta privada antes de proteger su registro histórico público.
