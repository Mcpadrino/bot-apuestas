# Transición de escritura a Fase 5

## Inventario inicial

Se comprobó la constancia local del respaldo restaurado de 77 tablas. Las huellas de usuarios históricos, apuestas, movimientos, archivo deportivo, pronósticos, Melate, publicaciones y avisos coinciden con esa copia. Progol conserva 16 filas con una huella distinta. Desde el respaldo se incorporó una identidad de Supabase Auth y su enlace con Bitácora. La copia completa sigue siendo referencia histórica. Antes de retirar o sustituir escritores históricos, archivar de forma privada los cambios de Progol y el estado actual de Auth, su vínculo y sus configuraciones. Mantener también una copia de los nuevos datos personales de Nexo una vez habilitados.

La cuenta del propietario tiene 167 avisos, 139 sin leer de los últimos 30 días. La insignia `99+` es coherente con el conteo actual. La próxima etapa puede habilitar el marcado por aviso y de todos preservando el historial.

## Activación y reversión

1. Confirmar que el Preview corresponde a `nexo/fase5-social` y a su SHA revisado. Configurar `NEXO_V1_PREVIEW=1`, `NEXO_V1_HOST` con el alias exacto de esa rama y `NEXO_V1_COMMIT` con el SHA completo. Adjuntar únicamente a esa rama la misma referencia, huella y credenciales necesarias para lectura. La clave `NEXO_V1_SERVICE_KEY` se configura como secreto exclusivo en Vercel.
2. Tras aprobar el corte personal, aplicar [la migración transaccional](../supabase/fase5/migrations/20261212025246_nexo_fase5_personal.sql) sobre el proyecto `bot-apuestas` verificado. Comprobar RLS, ausencia de permisos directos y ejecución exclusiva por el rol de servidor. Las tablas se instalan sin permisos de escritura activos.
3. Confirmar el UUID de la cuenta ya vinculada, el correo verificado y la identidad histórica. En una transacción, insertar o activar en `privado.nexo_fase5_permisos` las filas de ese UUID con capacidades `perfil_texto`, `tema` y `fav`, limitando el alta a la cuenta revisada. Verificar las filas resultantes antes de confirmar.
4. Establecer `NEXO_FASE5_PERSONAL=1` solo en ese Preview y redeplegar exactamente el commit autorizado. Confirmar desde el alias que una solicitud anónima no pueda editar y que la cuenta autorizada vea las capacidades previstas. Guardar un cambio voluntario, comprobarlo en otro dispositivo y verificar que Bitácora siga mostrando sus valores históricos.
5. Para retirar las escrituras ejecutar [desactivar.sql](../supabase/fase5/desactivar.sql). Se conservan los cambios y las sesiones de Bitácora. Para volver también a la vista histórica, retirar `NEXO_FASE5_PERSONAL` en la rama y redeplegar. La reversión evita restaurar sobre tablas vivas.

## Automatizaciones

El proyecto compartido registra 12 tareas activas de Cron en GMT. La instancia operativa sigue siendo Bitácora. La rama Fase 5 carece de tareas activas de escritura.

| Responsabilidad | Cron operativo | Entrada GitHub relacionada |
| --- | --- | --- |
| Resultados, archivo y estadísticas derivadas | `resultados-15min`, `resultados-madrugada` | `resultados.yml` |
| Pronósticos y evaluación | `guru-manana`, `guru-tarde` | `pronosticos.yml`, `guru_excel.yml` |
| Exportación | `guru-excel` | `guru_excel.yml` |
| Laboratorio | `melate-registro`, `progol` | `progol.yml` |
| Avisos y resúmenes | `alertas-manana`, `alertas-tarde`, `resumen-lunes`, `resumen-push` | `alertas.yml`, `resumen.yml` |
| Respaldo | `respaldo-mes` | `respaldo.yml` |

La recalibración y la actualización del archivo deben verificarse dentro de sus productores de resultados y pronósticos antes de sustituir un cron. `esquema.yml` tiene un horario semanal para el esquema. Las entradas operativas restantes se ejecutan por lanzamiento manual. El corte futuro cambia una responsabilidad por vez. Antes de activarla, ensayar reintentos, elegir una clave única acorde con el resultado del proveedor y comprobar que la ejecución repetida conserva el mismo resultado. Después, pausar el escritor anterior, activar el reemplazo y comparar el primer ciclo. Ante una discrepancia, pausar el nuevo escritor antes de reactivar el anterior. Mantener los modelos y sus resultados históricos como referencia.
