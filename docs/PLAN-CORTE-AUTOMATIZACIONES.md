# Plan de corte de automatizaciones

Se verificaron por consulta las 12 tareas activas del proyecto Supabase de Bitácora. Los horarios siguientes son los registrados en Cron, en UTC. `esquema.yml` tiene además su propio horario en GitHub Actions.

| Cron | Expresión | Escritor actual | Reemplazo y comprobación prevista |
| --- | --- | --- | --- |
| `alertas-manana` | `0 13 * * *` | `alertas.yml`, scripts de alertas | Separar el escaneo de la entrega. Repetir mismo evento, tipo y destinatario para verificar deduplicación. |
| `alertas-tarde` | `0 0 * * *` | `alertas.yml` | Validar deduplicación entre franjas y conservación de cuotas del proveedor. |
| `guru-manana` | `25 13 * * *` | `pronosticos.yml` | Preservar instante de emisión, evento y versión del modelo. Comparar archivo, calibración y evaluación con la misma entrada. |
| `guru-tarde` | `25 0 * * *` | `pronosticos.yml` | Verificar que dos franjas válidas no dupliquen la misma emisión ni sobrescriban predicciones anteriores. |
| `guru-excel` | `45 13 * * *` | `guru_excel.yml` | Generar el archivo con el mismo corte, filas y columnas. Entregar por canal autenticado. |
| `melate-registro` | `7 * * * *` | `/api/melate?op=registro` de V1 | Comparar sorteo, juego y concurso. Probar reintento después de resultados incompletos. |
| `progol` | `23 1,7,13,19 * * *` | `progol.yml` | Comparar concurso, encuentro, selección y cierre. La ruta protegida ya acepta operaciones de Progol. |
| `respaldo-mes` | `7 15 1 * *` | `respaldo.yml` | Crear respaldo privado, cotejar integridad y ensayar restauración. Verificar retención y confidencialidad antes de mover el destino. |
| `resultados-15min` | `2,17,32,47 0-7,12-23 * * *` | `resultados.yml` | Probar evento y estado estable del proveedor, correcciones y cierre idempotente de derivados. |
| `resultados-madrugada` | `17 8-11 * * *` | `resultados.yml` | Probar transiciones entre franjas, reintento y consistencia de resultados y estadísticas. |
| `resumen-lunes` | `0 3 * * 1` | `resumen.yml` | Separar cálculo y transporte. Comprobar corte semanal y deduplicación por cuenta y periodo. |
| `resumen-push` | `1 * * * *` | `/api/telegram?resumen_push=1` de V1 | Probar ruta independiente, contenido sin importes, preferencias y silencio antes del primer envío real. |

## Protocolo por tarea

1. Identificar todo escritor, horario, entrada, credencial y relación afectada. Guardar la definición y el punto de recuperación de esa tarea.
2. Ejecutar el reemplazo sin horario en una base o fixture controlado. Comparar resultados con el escritor actual. Probar invocaciones repetidas, concurrencia y reintento tras una interrupción.
3. Definir una clave idempotente basada en la identidad propia del evento o periodo. Verificar correcciones legítimas. Aplicar cambios de índices o esquema solo con aprobación y reversión.
4. Solicitar la aprobación del corte concreto. Pausar el escritor anterior. Confirmar que terminó cualquier ejecución en curso. Activar únicamente el reemplazo de la tarea aprobada.
5. Comparar el primer ciclo real con los conteos, periodos y registros de referencia. Si falla, pausar primero el reemplazo, conservar resultados ya comprometidos y reactivar el anterior con su configuración registrada.

Las doce tareas permanecen activas en su configuración de origen. Los equivalentes propuestos requieren pruebas y aprobación individual antes de programarse.

El trabajador nuevo de Web Push es un consumidor adicional de la bandeja social. Melate ya consulta su ruta HTTP sin Telegram. Progol tiene una ruta protegida para escritura separada del transporte del workflow. Los resultados, pronósticos, exportación, alertas, resumen semanal y respaldos conservan workflows con entrega a Telegram. `resumen-push` usa el endpoint histórico del bot aunque el envío final pueda ser Web Push. El [canal nuevo](FASE8-WEB-PUSH.md) y su reversión no cambian ninguno de esos productores.
