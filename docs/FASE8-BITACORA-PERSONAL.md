# Fase 8 · Escrituras personales y sociales

El PR #5 se integró y se publicó como `efc168a` en el alias Beta. Las dos migraciones se aplicaron a Supabase bot-apuestas con autorización expresa y una nueva copia privada. Se cotejaron conteos y huellas de las 95 tablas preexistentes, incluido Cron. Las pruebas transaccionales de escritura y aislamiento se revirtieron. Los 19 permisos anteriores y las 12 tareas Cron siguen activos. Las diez capacidades nuevas son exclusivas de la cuenta histórica de luis.

## Migraciones y autorización

1. [Bitácora personal](../supabase/fase8/migrations/20261212210149_nexo_fase8_bitacora.sql) agrega un diario privado por persona y su tabla de capacidades. Separa `leer`, `crear`, `editar`, `resultados`, `archivar` y `movimientos`.
2. [Historias y reacciones](../supabase/fase8/migrations/20261212210818_nexo_fase8_interacciones.sql) agrega sus propias tablas y capacidades `leer`, `publicar`, `archivar` y `reaccionar`.

La activación usa `NEXO_FASE8_BITACORA=1` y `NEXO_FASE8_INTERACCIONES=1` solo en el Preview de `nexo/beta`. Los archivos de migración son aditivos y dejan las tablas de permisos vacías hasta la concesión explícita. Historias y reacciones también exigen un perfil social. La cuenta de luis puede crearlo en Perfil → Configuración → Perfil social.

## Contratos

- `bitacora_personal` recibe `listar`, `crear`, `movimiento`, `editar`, `resultado` o `archivar`. El titular proviene de la sesión y el servidor descarta cualquier identidad declarada por el cliente. La llave de alta permite reintentar con el mismo registro. Las ediciones usan versión. El archivo es reversible. Los montos se registran en MXN y el CSV de Nexo incluye activos y archivados. El exportador conserva como texto los conceptos que un programa de hojas de cálculo podría interpretar como fórmula. El Excel histórico conserva su ruta original.
- `interacciones` recibe `historias`, `publicar`, `archivar` o `reaccionar`. Las historias de texto son privadas por defecto. Las de seguidores respetan solicitud aprobada, bloqueos e identidad social visible. Vencen en 24 horas y archivar conserva la fila. Los «Me gusta» se aplican a publicaciones que el actor puede ver, sin cambios a su visibilidad ni al modelo de comentarios.
- Las nuevas tablas tienen RLS sin exposición directa al cliente. Sus RPC de servidor tienen permisos específicos. Los controles de rama, SHA, alias, origen, sesión y prueba de respaldo ya existentes siguen siendo necesarios. Las tablas y escritores históricos permanecen intactos.

## Reversión

Retirar las dos banderas del Preview suspende el acceso desde la web en el siguiente despliegue. Para suspender operaciones en la base, usar los scripts [Bitácora](../supabase/fase8/desactivar-bitacora.sql) e [Interacciones](../supabase/fase8/desactivar-interacciones.sql) para el módulo correspondiente. Desactivan sus nuevas capacidades y conservan todos los registros. Para revertir el código, usar el procedimiento [Beta](NEXO-BETA.md).

## Web Push

La [implementación de Web Push](FASE8-WEB-PUSH.md) prepara suscripciones por dispositivo, preferencias, una cola de avisos sociales y una prueba que se programa desde Nexo. Su migración, configuración de claves y ciclo físico requieren un corte independiente. Los resultados deportivos y las noticias del equipo necesitan productores verificados propios.
