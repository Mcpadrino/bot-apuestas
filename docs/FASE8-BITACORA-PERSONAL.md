# Fase 8 · Escrituras personales y sociales

## Migraciones y autorización

1. [Bitácora personal](../supabase/fase8/migrations/20261212210149_nexo_fase8_bitacora.sql) agrega un diario privado por persona y su tabla de capacidades. Separa `leer`, `crear`, `editar`, `resultados`, `archivar` y `movimientos`.
2. [Historias y reacciones](../supabase/fase8/migrations/20261212210818_nexo_fase8_interacciones.sql) agrega sus propias tablas y capacidades `leer`, `publicar`, `archivar` y `reaccionar`.

Aplicar cada migración requiere autorización propia en Supabase bot-apuestas. Después, conceder las capacidades aprobadas exclusivamente al UUID histórico verificado de `luis` y comprobar los 19 permisos anteriores. Las activaciones requieren respectivamente `NEXO_FASE8_BITACORA=1` y `NEXO_FASE8_INTERACCIONES=1` solo en el Preview de `nexo/beta`, con publicación de un SHA revisado. Historias y reacciones también exigen perfil social habilitado. Los archivos de migración son aditivos y dejan las tablas de permisos vacías.

## Contratos

- `bitacora_personal` recibe `listar`, `crear`, `movimiento`, `editar`, `resultado` o `archivar`. El titular proviene de la sesión y el servidor descarta cualquier identidad declarada por el cliente. La llave de alta permite reintentar con el mismo registro. Las ediciones usan versión. El archivo es reversible. Los montos se registran en MXN y el CSV de Nexo incluye activos y archivados. El exportador conserva como texto los conceptos que un programa de hojas de cálculo podría interpretar como fórmula. El Excel histórico conserva su ruta original.
- `interacciones` recibe `historias`, `publicar`, `archivar` o `reaccionar`. Las historias de texto son privadas por defecto. Las de seguidores respetan solicitud aprobada, bloqueos e identidad social visible. Vencen en 24 horas y archivar conserva la fila. Los «Me gusta» se aplican a publicaciones que el actor puede ver, sin cambios a su visibilidad ni al modelo de comentarios.
- Las nuevas tablas tienen RLS sin exposición directa al cliente. Sus RPC de servidor tienen permisos específicos. Los controles de rama, SHA, alias, origen, sesión y prueba de respaldo ya existentes siguen siendo necesarios. Las tablas y escritores históricos permanecen intactos.

## Reversión

Retirar las dos banderas del Preview suspende el acceso desde la web en el siguiente despliegue. Para suspender operaciones en la base, usar los scripts [Bitácora](../supabase/fase8/desactivar-bitacora.sql) e [Interacciones](../supabase/fase8/desactivar-interacciones.sql) para el módulo correspondiente. Desactivan sus nuevas capacidades y conservan todos los registros. Para revertir el código, usar el procedimiento [Beta](NEXO-BETA.md).

## Web Push

El corte de entrega se prepara para después de habilitar y probar las escrituras personales. Los tipos nuevos deben salir de eventos deportivos y sociales admitidos, encolar por destinatario con deduplicación y respetar el silencio. La suscripción, renovación, prueba y baja deben estar ligadas a la cuenta y al dispositivo. La pantalla bloqueada solo recibe un mensaje genérico y una ruta que vuelve a comprobar la sesión. La recepción física con Nexo cerrado, el reemplazo de productores y la activación requieren las comprobaciones de [Independencia de Telegram](INDEPENDENCIA-TELEGRAM.md).
