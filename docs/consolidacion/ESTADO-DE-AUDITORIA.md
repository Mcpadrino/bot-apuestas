# Estado de auditoría de Nexo

Referencia [94801e1](https://github.com/Mcpadrino/bot-apuestas/tree/94801e1/docs/auditoria). Beta autorizada `4f4fa29` del PR #12. «Real» indica observación de servicios activos. «Publicada» indica que el código o migración está en Beta. «Aislada» indica pruebas locales de código, PostgreSQL o navegador. Los 33 hallazgos se mantienen rastreables.

| Hallazgo | Estado y evidencia de esta iteración | Criterio pendiente |
| --- | --- | --- |
| AUD-01 | Publicada. El propietario guardó las URL y las tres plantillas. Auth confirma Email activo, confirmación requerida y alta pública cerrada. | Comprobar que el enlace recibido abre el alias Beta. |
| AUD-02 | Publicada. Recuperación fija el alias Beta. La solicitud real para el buzón autorizado respondió 202 y Auth registró el evento de correo. | Confirmar recepción, cambio de contraseña y primer acceso con esa contraseña. |
| AUD-03 | Migración publicada después de comprobar manifiesto y CI. Solo `service_role` puede ejecutarla. PGlite cubre expiración, reintento y correo distinto. | La invitación de prueba sigue vigente y se recupera con enlace nuevo. La reasociación de una invitación vencida sigue respaldada por pruebas aisladas. |
| AUD-04 | Publicada. Los retornos estándar limpian tokens, códigos y errores antes de navegar. | Confirmar comportamiento del enlace real en navegador o PWA. |
| AUD-05 | El propietario configuró Gmail SMTP. Auth registró un evento de correo para la solicitud real. | Verificar recepción física del correo y disponibilidad para los tres buzones del piloto. |
| AUD-06 | Preparada. El diagnóstico de paridad obtuvo cero colisiones y cero permisos huérfanos en Beta. La prueba aislada detecta privilegios elevados en un invitado ficticio. | Implementar la concesión ordinaria central y probar tres altas sin SQL manual. |
| AUD-07 | Preparados el ensayo contra Auth local y las plantillas para Mailpit. CLI 3.6.0 inicializa el proyecto local, pero este equipo carece de Docker o Podman disponibles. | Ejecutar el ensayo en un host aislado con contenedores y la prueba en el buzón real. |
| AUD-08 | Real. El catálogo confirma 17 funciones públicas privilegiadas ejecutables por anon. El inventario identifica consumidores backend. | Cotejar consumidores y preparar y ensayar una revocación granular antes del corte. |
| AUD-09 | Las identidades y sesiones paralelas continúan. Diseñada la convergencia por UUID, estado y emisor. | Migrar y verificar cuentas y capacidades contra una restauración. |
| AUD-10 | Siguen las guardas por rama, host y SHA para el proyecto compartido. | Retirar banderas solo tras consolidar permisos y separar escritores. |
| AUD-11 | PR #13 preparado. Se confirmó en Beta que faltan la columna y la RPC de lectura de adjuntos. | Ensayar ambas con la estrategia social aprobada y acceso por visibilidad antes de desplegar. |
| AUD-12 | Esta matriz distingue estado real, aislado y pendiente. Documentación de fases queda como histórico. | Actualizar la matriz funcional de Beta después de cada verificación real. |
| AUD-13 | El historial de migraciones sigue disperso. La nueva migración usa el directorio estándar y fue creada con CLI. | Reconciliar las versiones vivas sin volver a aplicar DDL existente. Ensayar desde copia. |
| AUD-14 | Sin nueva evidencia de uso real de las funciones sociales y de Bitácora citadas por la auditoría. | Validar en cuentas piloto. |
| AUD-15 | Continúa la protección de Auth y la reserva temporal propia. | Medir límites en la frontera y elegir un mecanismo sin enumeración. |
| AUD-16 | Se mantienen las guardas de origen y los controles de respuestas privadas. | Ensayar protección de framing y CSP en reporte, revisar recursos y migrar a aplicación gradual. |
| AUD-17 | La limpieza de retornos se concentra en `beta-access.js`. `main.js` conserva el estado histórico. | Extraer dominios tras estabilizar Auth y medir carga. |
| AUD-18 | Las rutas heredadas señaladas aún existen. | Ocultar operaciones 409 de la navegación activa con pruebas de enlaces y accesibilidad. |
| AUD-19 | Las imágenes siguen en PostgreSQL. Se definió el corte a Storage privado con controles de visibilidad. | Ensayar permisos, expiración, copia y preservación de originales. |
| AUD-20 | Real. 13 tareas activas y una histórica pausada. Se separó localmente el cálculo de propuestas de resultados y se cotejó con Beta usando entradas controladas. | Sustituir el transporte, ensayar idempotencia de escritura y ciclos reales, y autorizar cortes individuales. |
| AUD-21 | Se conserva diagnóstico Web Push, registro Cron y GitHub Actions. | Registrar salida HTTP y efecto de cada escritor con alertas operativas verificadas. |
| AUD-22 | Real. 27 tablas con privilegios amplios a anon. Se conservan sus controles actuales. | Mapear accesos directos, ensayar mínimos permisos y medir regresiones antes de revocar. |
| AUD-23 | Renovación automática y cola huérfana siguen pendientes según el código del Service Worker. | Ensayar renovación real de un dispositivo y caducidad. |
| AUD-24 | Decisión actualizada. Un solo bot-apuestas al retirar Bitácora; la cafetería queda fuera. | Aislar roles, esquemas y credenciales dentro del proyecto. |
| AUD-25 | Publicada. Mensajes distinguen sesión previa, enlace usado o vencido, invitación no disponible y alta incompleta. | Verificar el recorrido completo con correo real. |
| AUD-26 | PR #11 sigue congelado en borrador. Se revisaron dependencias de portabilidad y se recomienda reutilizarlas después de identidad canónica. | Adaptar el contrato y revisar baja definitiva separada. |
| AUD-27 | El alias Preview y el procedimiento revisado siguen siendo la mejor opción de transición. | Evaluar proyecto Vercel dedicado cuando el dominio antiguo ya no tenga consumidores. |
| AUD-28 | El código antiguo de mascota permanece disponible en V1. | Retirar su ruta y revisar errores después del corte, conservando los datos. |
| AUD-29 | Sigue pendiente la configuración de contraseñas filtradas y la extensión de red. | Revisar plan de Auth y mover la extensión en un ensayo, antes de cualquier corte. |
| AUD-30 | Persiste el almacén de sesiones antiguo. | Consolidar y probar purga de expiradas con revocación. |
| AUD-31 | Versión del shell incrementada para cambios de Auth. | Configurar versionado derivado del despliegue y purga del caché de contenido compartido. |
| AUD-32 | Las pruebas de Auth, PGlite y Chromium de la aplicación mantienen cobertura. | Integrar las pruebas visuales accesibles y fijar una instalación de navegador reproducible. |
| AUD-33 | Pantallas huérfanas de V1 inventariadas. Código estable archivado mediante una etiqueta. | Retirar de la carga inicial tras comprobar visuales y consumidores. |
