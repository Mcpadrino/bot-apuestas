# Plan de corte de automatizaciones

Se verificaron las definiciones y el último ciclo exitoso de las 12 tareas activas en Supabase bot-apuestas. Los horarios de la tabla son los registrados en Cron, en UTC. `esquema.yml` tiene además su propio horario en GitHub Actions.

| Cron | Expresión | Dependencia verificada | Reemplazo y comprobación prevista |
| --- | --- | --- | --- |
| `alertas-manana` | `0 13 * * *` | `alertas.yml` ejecuta `bot_apuestas.py escanear --telegram` y avisa errores por el bot. | Separar escaneo y exportación de líneas de la entrega. Repetir evento, tipo y destinatario para verificar deduplicación. Mantener las señales de mercado dentro de la app. |
| `alertas-tarde` | `0 0 * * *` | Comparte escáner y transporte con `alertas-manana`. | Validar deduplicación entre franjas y conservación de cuotas del proveedor. |
| `guru-manana` | `25 13 * * *` | `pronosticos.py` autentica lecturas y escrituras con el token del bot. Envía el resumen por Telegram. | Separar el acceso del escritor y la entrega. Preservar instante de emisión, evento, modelo y versión. Comparar archivo, calibración y evaluación con la misma entrada. |
| `guru-tarde` | `25 0 * * *` | Comparte escritor y transporte con `guru-manana`. | Verificar que las dos franjas conservan emisiones válidas y que reintentos de la misma franja carecen de efectos duplicados. |
| `guru-excel` | `45 13 * * *` | `guru_excel.py` usa credenciales del bot para consultar y entrega un archivo al propietario por Telegram. | Generar el archivo con el mismo corte, filas y columnas. Entregar por canal autenticado. Comparar huella de datos y corte antes de conmutar. |
| `melate-registro` | `7 * * * *` | Independiente. Cron llama `/api/melate?op=registro` directamente. | Conservar el escritor. Una futura prueba de regresión debe verificar sorteo, juego y concurso después de reintentar una fuente incompleta. |
| `progol` | `23 1,7,13,19 * * *` | La tarea histórica está pausada. `nexo-progol-operativo` llama al escritor independiente con el mismo horario. | Primer ciclo real verificado. Conserva los concursos cerrados y utiliza la misma lógica matemática. |
| `respaldo-mes` | `7 15 1 * *` | `respaldo.py` usa el token del bot en la extracción y entrega privada. | Crear respaldo privado, cotejar integridad y ensayar la restauración. Verificar retención y confidencialidad antes de mover el destino. |
| `resultados-15min` | `2,17,32,47 0-7,12-23 * * *` | `resultados.py` autentica lecturas y escrituras por rutas del bot y emite avisos históricos. | Preparar entrada de servicio para el mismo escritor. Probar clave de evento, correcciones y cierre idempotente de derivados. |
| `resultados-madrugada` | `17 8-11 * * *` | Comparte escritor y credenciales con `resultados-15min`. | Probar cambios de franja, reintento y consistencia de resultados y estadísticas. |
| `resumen-lunes` | `0 3 * * 1` | `resumen_semanal.py` solicita datos y entrega el resumen con el token del bot. | Separar cálculo y transporte. Comprobar corte semanal y deduplicación por cuenta y periodo. Mantener cifras privadas dentro de la app. |
| `resumen-push` | `1 * * * *` | El transporte final es Web Push. El disparador sigue en la ruta `/api/telegram?resumen_push=1` y usa la clave del bot. | Comparar con la ruta independiente, aplicar texto genérico, preferencias y silencio. Ensayar el corte del escritor legado por separado. |
| `nexo-fase8-push` | `* * * * *` | Independiente. Usa la cola y el endpoint de Nexo, con su clave en Vault. | Conservar. Beta registra el HTTP del proveedor. Ya se confirmó recepción en el Galaxy S25+. |

## Protocolo por tarea

1. Identificar todo escritor, horario, entrada, credencial y relación afectada. Guardar la definición y el punto de recuperación de esa tarea.
2. Ejecutar el reemplazo sin horario en una base o fixture controlado. Comparar resultados con el escritor actual. Probar invocaciones repetidas, concurrencia y reintento tras una interrupción.
3. Definir una clave idempotente basada en la identidad propia del evento o periodo. Verificar correcciones legítimas. Aplicar cambios de índices o esquema solo con aprobación y reversión.
4. Solicitar la aprobación del corte concreto. Pausar el escritor anterior. Confirmar que terminó cualquier ejecución en curso. Activar únicamente el reemplazo de la tarea aprobada.
5. Comparar el primer ciclo real con los conteos, periodos y registros de referencia. Si falla, pausar primero el reemplazo, conservar resultados ya comprometidos y reactivar el anterior con su configuración registrada.

Las otras once tareas originales y Web Push permanecen activas con su configuración previa. Cada sustitución requiere pruebas controladas y aprobación individual antes de cambiar la programación real.

El trabajador nuevo `nexo-fase8-push` consume la bandeja social de Nexo cada minuto. Su disparador y sus respuestas HTTP ya se verificaron en el alias Beta. Los productores adicionales son lectores de ESPN y Supabase Auth, con sus referencias y cola privadas. El [canal nuevo](FASE8-WEB-PUSH.md) conserva los escritores de resultados, predicciones, estadísticas, Melate, Progol y resúmenes anteriores.

## Corte de Progol verificado

Progol implementa un transporte alternativo en `progol.py` con `NEXO_BETA_URL` y `NEXO_JOB_KEY`. La alternativa preparada en `/api/automatizacion` exige el Preview autorizado, la bandera `NEXO_PROGOL_OPERATIVO=1`, la clave de tarea y una fila de control activa. La [migración del escritor](../supabase/fase8/migrations/20261213073000_nexo_fase8_progol_operacion.sql) y la [del disparador](../supabase/fase8/migrations/20261213164000_nexo_progol_despacho.sql) se aplicaron primero con el control apagado. Las pruebas aisladas comparan el concurso con la misma entrada en V1, verifican idempotencia de altas y resultados, aplican una corrección legítima y comprueban que un concurso cerrado conserva su pronóstico.

1. Antes de un corte autorizado, cotejar las filas históricas de Progol por `(juego, concurso)` y guardar la definición de la tarea 12.
2. Publicar la ruta con su control apagado, pausar solo la tarea 12 y comprobar que el último workflow histórico terminó.
3. Activar su reemplazo con las mismas cuatro horas UTC. Usar exclusivamente el modo alternativo de `progol.py`. Verificar el primer ciclo y los cambios esperados en las filas.
4. Para volver, usar [la reversión transaccional](../supabase/fase8/revertir-progol-despacho.sql). Pausa el reemplazo y desactiva su permiso de escritura antes de reactivar el original. Confirmar las tareas activas y cotejar los concursos. La definición y los datos que existían antes del corte quedaron en el respaldo privado.

La copia privada de Progol se restauró en PGlite y se cotejaron 16 filas y la definición de la tarea histórica. Su SHA-256 es `df34e7dc3884960fbdf0ad62f9651328c5364cd3b2057c60949701b362d0e3f2`. El primer despacho real se lanzó tras pausar la tarea histórica y confirmar que no quedaban ejecuciones previas. Conservó las 16 filas, no modificó resultados y actualizó únicamente los concursos abiertos Media 826 y Protouch 899. Quedaron activas 13 tareas, incluido el reemplazo. [Prueba sin escrituras desde Supabase](https://github.com/Mcpadrino/bot-apuestas/actions/runs/49134190983) · [Primer ciclo real](https://github.com/Mcpadrino/bot-apuestas/actions/runs/49134418378)

Melate ya se distingue por `(juego, concurso, teoria)` y su inserción ignora un concurso repetido. Su Cron actual continúa en la ruta HTTP. Para los dos horarios de resultados se conserva un único plan de escritor. La validación debe comparar el archivo por ID de evento y los derivados de Bitácora por su estado final antes de mover cualquiera de las franjas.

## Respaldo mensual

`respaldo.py --entrada-json datos.json --salida-xlsx respaldo.xlsx` genera el mismo libro desde un archivo privado de una sola cuenta, con `nombre` y `apuestas`. No realiza solicitudes a proveedores ni entrega archivos por mensajería. El archivo de salida se crea una sola vez. Etiquetas y selecciones permanecen como texto en la hoja.

La siguiente comprobación es obtener una exportación individual del mismo corte con autorización de la cuenta, cotejar filas, resultados y montos, y probar retención y restauración en almacenamiento privado. La tarea mensual existente conserva su horario y su transporte. Los cortes de resultados, modelos, calibración y resúmenes conservan sus condiciones individuales descritas arriba.
