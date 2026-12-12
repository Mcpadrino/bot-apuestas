# Fase 8 · Experience

Base `0375bb4` de `nexo/beta`. Cambios preparados en `nexo/fase8-experience` para revisión. El alias Beta y la configuración de credenciales siguen el [procedimiento revisado](NEXO-BETA.md).

## Primera entrega

- Se registró la [matriz previa](MATRIZ-FUNCIONAL.md). La [arquitectura de información](ARQUITECTURA-INFORMACION.md) unifica los nombres visibles, mantiene cinco destinos y conserva fragmentos históricos.
- Privacidad usa interruptores semánticos con el estilo Liquid existente. El formulario de alias explica el formato, normaliza, muestra la vista previa, conserva el texto ante errores y diferencia formato de conflicto. El servidor valida el mismo contrato y PostgreSQL resuelve disponibilidad al confirmar el guardado.
- Bitácora muestra las restricciones en las operaciones afectadas. Historial, movimientos y exportación siguen disponibles para consultar. El Comparador obtiene señales históricas y compara contra un umbral estimado. La vía de Beta evita guardar cotizaciones, revelar votantes y disparar notificaciones.
- Notificaciones mantiene el marcado en la bandeja. La entrega y los avisos deportivos tienen sus propios requisitos.
- Caché de shell renovada. Melate, Progol, modelos, animaciones, experiencias y presets conservan sus implementaciones.

## Verificación

- `npm ci` y `npm test` en `telegram/`. La suite de Playwright verifica la ruta desde Configuración, el tamaño del interruptor, alias inválido, alias ocupado con texto conservado y alta normalizada. También cubre las cuatro experiencias, persistencia, control de dispositivos, navegación y actualización PWA.
- La prueba de API comprueba que el Comparador devuelve señales mediante la consulta existente, rechaza peticiones sin sesión o desde otro host y omite las escrituras aunque el cliente indique una casa. Se comprueba que registro, cierres y cambios de movimientos siguen protegidos.
- `python -m unittest laboratorio.test_evaluar` desde la raíz. Los permisos, comentarios, seguimientos, privacidad y restauración se prueban con identidades de fixture y base aislada.
- Los resultados de navegador corresponden a emulación. El teléfono físico, la recepción Push real y el despliegue autenticado del nuevo SHA quedan para la validación posterior a la aprobación.

## Pendientes con autorización o validación

Las escrituras de Bitácora necesitan operaciones separadas para alta, edición propia, cierre, movimientos y archivo. Cada capacidad deberá resolver al actor por sesión, validar titularidad también en SQL, usar actualizaciones condicionadas a versión o estado y preservar el registro de cambios. La reversión suspende la capacidad y conserva los registros. Las escrituras destructivas y la activación de la migración compartida requieren aprobación.

Las altas de Push y los productores programados necesitan primero las pruebas y autorizaciones del [plan de automatizaciones](PLAN-CORTE-AUTOMATIZACIONES.md). La [separación de Telegram](INDEPENDENCIA-TELEGRAM.md) documenta el riesgo de pantalla bloqueada y la recepción física pendiente. Las invitaciones en Beta compartida, la entrega de correo real y la retención de cuenta siguen el [plan de onboarding](ONBOARDING-BETA.md).

El PR revisado debe superar la suite y recibir aprobación antes de publicar otro SHA en Beta. Para revertir la entrega, usar un PR de reversión por el mismo canal. La entrega carece de cambios de esquema, permisos, registros, modelos y horarios.
