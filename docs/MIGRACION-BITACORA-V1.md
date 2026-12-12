# Migración de Bitácora V1 a Nexo

La rama `nexo/migracion-bitacora-v1` parte de Fase 4. El destino aprobado es el proyecto Supabase **bot-apuestas**, el que usa el despliegue de Bitácora. La referencia se valida en el código y el instalador. La etiqueta [archivo/bitacora-v1](https://github.com/Mcpadrino/bot-apuestas/tree/archivo/bitacora-v1) apunta al commit `c848d070b1aa1b1c02a38a9f654b40c6ab25d1aa`, verificado como el último despliegue estable de `main`.

## Estado

| Paso | Estado |
| --- | --- |
| Verificar destino, versión y código de V1 | Completo mediante consulta de catálogo y metadatos de Vercel |
| Inventario | Completo mediante consultas de solo lectura. Se comprobaron datos de laboratorio, archivo deportivo, registros, movimientos, publicaciones, fotos y cuentas, así como relaciones huérfanas |
| Respaldo real y verificación de restauración | Respaldo generado con `pg_dump` y restaurado en PostgreSQL 17.11 aislado. Coinciden las huellas y conteos de 77 tablas, las funciones, los permisos y la configuración de PostgreSQL. |
| Migración, activación y reversión | Migración aditiva ensayada en la copia restaurada y aplicada en Bitácora con la compuerta deshabilitada. La vinculación de cuenta y la activación quedan pendientes. |
| Preview histórico | El código exige tanto la restauración verificada como la autorización por rama, commit y alias. El acceso real permanece cerrado hasta completar esos pasos. |

La revisión encontró tablas privadas históricas sin RLS. Se comprobó que `anon` y `authenticated` carecen de USAGE en el esquema y de lectura sobre esas tablas. La migración pone RLS y revocaciones explícitas en las tablas nuevas. Las funciones nuevas usan rutas de búsqueda vacías y la ejecución por PostgREST se limita al rol servidor. No se cambian permisos ni cuerpos de las funciones históricas en esta etapa.

## Datos y autenticación

El identificador que une apuestas, movimientos, publicaciones y perfil es `public.usuarios.chat_id`. Se mantiene. El operador vincula el UUID de una identidad de correo confirmada con la fila histórica existente. La restricción de unicidad impide vincular una cuenta a dos identidades. Las credenciales históricas conservan su propia tabla y su hash. El usuario de Nexo establece una contraseña nueva en Supabase Auth, y las sesiones de Nexo quedan en una tabla independiente con expiración de siete días.

El inventario de conservación incluye `archivo`, `pronosticos`, `config`, `melate_registro`, `progol`, `apuestas`, `movimientos`, `usuarios`, `publicaciones`, `cotizaciones`, `reacciones` y avisos. Las estadísticas calculadas siguen derivándose de las filas originales. Las fotos de publicación, avatar y portada observadas se encuentran dentro de PostgreSQL. Storage estaba vacío al inventariarlo y se vuelve a comprobar al respaldar. Las tablas de mascota, monedas, logros y juego forman parte del respaldo.

## Orden de transición

1. Crear y restaurar el respaldo siguiendo [Restauración](RESTAURACION-BITACORA-V1.md). Conservar las pruebas de integridad de forma privada. El instalador exige la constancia de restauración antes de preparar el esquema.
2. Aplicar la migración aditiva. Se comparan conteos y huellas de las tablas existentes dentro de una sola transacción. Se revierte todo si difieren. Agregar solo la identidad verificada del propietario. Confirmar acceso de lectura y aislamiento en el Preview exacto.
3. Mantener Bitácora como único escritor de tareas durante la consulta. La ruta de lectura de Comunidad filtra vigencia sin borrar historias. Se desactivan escrituras, recálculo automático, tareas y registro de sorteos desde el Preview. Los resultados del Laboratorio ligados a Supabase exigen sesión y se sirven sin caché.
4. Antes de la transición definitiva, revisar cola, idempotencia y programación. Para cada tarea, preparar su equivalente de Nexo, registrar horario y responsable, pausar la tarea antigua y activar su reemplazo una sola vez. Medir el primer resultado, la cantidad de filas y el consumo del proveedor. Si falla, pausar el reemplazo antes de reanudar la tarea anterior. Conservar primero archivo deportivo, calificación, Gurú, recalibración, Melate y Progol. Migrar Push y alertas después de verificar suscripciones por origen.
5. Presentar al propietario el respaldo restaurado, el corte y la reversión antes de cualquier retiro irreversible. Mantener [Bitácora archivada](ARCHIVO-BITACORA-V1.md). La primera entrega habilita consulta y autenticación, con las escrituras completas para una etapa posterior.

Durante la consulta se leen la bitácora personal, movimientos y estadísticas, el archivo deportivo, pronósticos, Laboratorio, perfil, Comunidad y bandeja. Los temas, fondos y favoritos se cargan desde las preferencias existentes. Cualquier cambio visual local se conserva en el dispositivo cuando no se sincroniza con el servidor. Registro nuevo, compartir, escribir en Comunidad y actualizar preferencias en el servidor requieren la etapa de escritura. La API rechaza mutaciones de negocio aunque se invoquen directamente.

## Configuración del Preview autorizado

En el proyecto Vercel existente, configurar todas las variables solo en **Preview → nexo/migracion-bitacora-v1**. Usar el alias de rama que aparece en Vercel. El URL inmutable de cada despliegue sirve para revisar diseño y estado, pero la conexión histórica exige el alias aprobado. [Variables de sistema](https://vercel.com/docs/environment-variables/system-environment-variables)

| Variable | Valor a obtener en privado |
| --- | --- |
| `NEXO_V1_PREVIEW` | `1` una vez restaurado y comprobado el respaldo |
| `NEXO_V1_HOST` | Alias exacto de rama, solo dominio, sin `https://` |
| `NEXO_V1_COMMIT` | SHA completo del commit aprobado |
| `NEXO_V1_BACKUP_SHA` | SHA-256 del archivo `bitacora.dump` en el manifiesto verificado |
| `SUPABASE_URL`, `SUPABASE_KEY`, `BOT_CLAVE` | URL y credenciales actuales de las RPC históricas del proyecto validado |
| `NEXO_AUTH_KEY` | Clave publicable de Auth del mismo proyecto |
| `NEXO_V1_SERVICE_KEY` | Clave secreta `sb_secret_` dedicada a Nexo, como secreto de Preview de esa rama. También admite una clave JWT `service_role` existente. |

Mantener el modo aislado de Fase 4 separado. No configurar estos valores en Production ni como valores generales de Preview. El backend comprueba además la huella del respaldo contra la tabla de control y exige la activación operativa. Al redeplegar otro commit, se debe aprobar su SHA y redeplegar en Preview.

1. Crear en Supabase Auth la identidad del propietario con correo verificado y contraseña única guardada en su gestor. Revisar el correo e identidad histórica antes de ejecutar la operación de vinculación. Los registros históricos no tienen una dirección de correo verificada que pueda importarse.
2. Para recuperación, configurar Site URL con el alias de rama aprobado y usar el enlace de la plantilla de Fase 4 `{{ .SiteURL }}/#auth=restablecer&amp;codigo={{ .TokenHash }}`. Mantener el registro público cerrado. Las contraseñas no se introducen en Git, SQL, herramientas de chat ni logs.
3. Publicar el Preview exacto con las variables anteriores, vincular la identidad y habilitar la consulta siguiendo [Restauración](RESTAURACION-BITACORA-V1.md). Entrar desde el teléfono con el correo y la contraseña nueva. Comparar apuestas recientes, movimientos, pronósticos y archivos de Melate y Progol contra V1.

La prueba de recuperación por correo y la comparación desde el teléfono requieren que la identidad del propietario esté vinculada y que el Preview autorizado tenga su secreto dedicado.
