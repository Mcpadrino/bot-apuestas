# Transición de escritura a Fase 5

## Inventario inicial

Se comprobó la constancia local del respaldo restaurado de 77 tablas. Las huellas de usuarios históricos, apuestas, movimientos, archivo deportivo, pronósticos, Melate, publicaciones y avisos coinciden con esa copia. Progol conserva 16 filas con una huella distinta. Desde el respaldo se incorporó una identidad de Supabase Auth y su enlace con Bitácora. La copia completa sigue siendo referencia histórica. Antes de retirar o sustituir escritores históricos, archivar de forma privada los cambios de Progol y el estado actual de Auth, su vínculo y sus configuraciones. Mantener también una copia de los nuevos datos personales de Nexo una vez habilitados.

El inventario de la cuenta del propietario registró 167 avisos, 139 sin leer de los últimos 30 días. La insignia `99+` correspondía al conteo real.

## Activación y reversión

1. Confirmar que el Preview corresponde a `nexo/fase5-social` y a su SHA revisado. Configurar `NEXO_V1_PREVIEW=1`, `NEXO_V1_HOST` con el alias exacto de esa rama y `NEXO_V1_COMMIT` con el SHA completo. Adjuntar únicamente a esa rama la misma referencia, huella y credenciales necesarias para lectura. La clave `NEXO_V1_SERVICE_KEY` se configura como secreto exclusivo en Vercel.
2. Tras aprobar el corte personal, aplicar [la migración transaccional](../supabase/fase5/migrations/20261212025246_nexo_fase5_personal.sql) sobre el proyecto `bot-apuestas` verificado. Comprobar RLS, ausencia de permisos directos y ejecución exclusiva por el rol de servidor. Las tablas se instalan sin permisos de escritura activos.
3. Confirmar el UUID de la cuenta ya vinculada, el correo verificado y la identidad histórica. En una transacción, insertar o activar en `privado.nexo_fase5_permisos` las filas de ese UUID con capacidades `perfil_texto`, `tema` y `fav`, limitando el alta a la cuenta revisada. Verificar las filas resultantes antes de confirmar.
4. Establecer `NEXO_FASE5_PERSONAL=1` solo en ese Preview y redeplegar exactamente el commit autorizado. Confirmar desde el alias que una solicitud anónima no pueda editar y que la cuenta autorizada vea las capacidades previstas. Guardar un cambio voluntario, comprobarlo en otro dispositivo y verificar que Bitácora siga mostrando sus valores históricos.
5. Para retirar las escrituras ejecutar [desactivar.sql](../supabase/fase5/desactivar.sql). Se conservan los cambios y las sesiones de Bitácora. Para volver también a la vista histórica, retirar `NEXO_FASE5_PERSONAL` en la rama y redeplegar. La reversión evita restaurar sobre tablas vivas.

Se ejecutó y verificó el corte inicial con `63b6c17`. Los tres permisos aprobados quedaron activos para `luis`. La comprobación entre dos sesiones usó el valor de tema que ya estaba visible. Las huellas de 11 relaciones y el recuento de 12 tareas no cambiaron durante la transacción.

## Tramos de medios, avisos y comunidad

1. [Medios](../supabase/fase5/migrations/20261212060951_nexo_fase5_medios.sql) agrega las capacidades `avatar` y `portada` con una tabla privada. Aplicar la migración en transacción tras aprobación y conceder cada capacidad únicamente a la cuenta aprobada. Para retirar ese acceso, ejecutar [desactivar-medios.sql](../supabase/fase5/desactivar-medios.sql). Los JPEG permanecen almacenados y el perfil vuelve a mostrar sus fotos históricas cuando se retiran ambos permisos.
2. [Avisos](../supabase/fase5/migrations/20261212061424_nexo_fase5_avisos.sql) sigue a medios y utiliza una tabla privada de confirmaciones. Tras aprobación, conceder `bandeja_leer` y/o `bandeja_leer_todo` únicamente a las cuentas autorizadas, configurar `NEXO_FASE5_AVISOS=1` solo en el Preview autorizado y redeplegar el SHA exacto. Ejecutar [desactivar-avisos.sql](../supabase/fase5/desactivar-avisos.sql) para retirar escrituras y conservar lo leído en Nexo. Retirar la bandera si se necesita restablecer la vista histórica de la bandeja.
3. [Publicaciones](../supabase/fase5/migrations/20261212062033_nexo_fase5_publicaciones.sql) sigue a avisos y usa su propia tabla privada. Tras aprobación, conceder a cada cuenta las capacidades específicas `publicar_permanente`, `editar_publicacion` y/o `archivar_publicacion`. Configurar `NEXO_FASE5_PUBLICACIONES=1` únicamente en el Preview autorizado. [Desactivar publicaciones](../supabase/fase5/desactivar-publicaciones.sql) bloquea las escrituras y conserva las filas. Retirar la bandera oculta también la sección.
4. [Comentarios](../supabase/fase5/migrations/20261212062636_nexo_fase5_comentarios.sql) requiere el esquema de publicaciones. Tras aprobación, activar `NEXO_FASE5_COMENTARIOS=1` solo en el Preview autorizado y conceder `comentar` y/o `archivar_comentario` a cada cuenta aprobada. [Desactivar comentarios](../supabase/fase5/desactivar-comentarios.sql) suspende escrituras conservando los hilos. Retirar la bandera oculta los hilos de la interfaz.
5. Para cada tramo comprobar el SHA y el alias móvil, las capacidades efectivas, dos sesiones y la separación entre cuentas en una base de prueba. Las pruebas de escritura con datos reales necesitan una operación autorizada y su valor de restauración. Registrar qué datos nuevos hay que incluir en los respaldos privados.

Los pasos de medios y avisos se aprobaron exclusivamente para `luis`. Se aplicó el SQL revisado de `f3a1e16` en una única transacción, con pruebas bajo un punto de restauración. Al confirmar, las tablas nuevas de medios y confirmaciones estaban vacías y las huellas de Bitácora y de los cambios iniciales de Nexo seguían iguales. Publicaciones y comentarios siguen pendientes de activación.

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
