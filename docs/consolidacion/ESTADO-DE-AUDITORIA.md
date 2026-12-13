# Estado de auditoría de Nexo

Referencia [94801e1](https://github.com/Mcpadrino/bot-apuestas/tree/94801e1/docs/auditoria), Beta `654a539`. «Real» indica observación de servicios activos. «Aislada» indica pruebas locales de código, PostgreSQL o navegador. Los 33 hallazgos se mantienen rastreables. Un cambio preparado no implica despliegue.

| Hallazgo | Estado y evidencia de esta iteración | Criterio pendiente |
| --- | --- | --- |
| AUD-01 | Real. El registro de Auth documentó el envío, el consumo de la invitación y la redirección a localhost. Plantillas de Nexo preparadas. | Guardar las URL y plantillas en bot-apuestas y comprobar el correo de extremo a extremo. |
| AUD-02 | Aislada. Recuperación usa explícitamente el alias Beta y prueba su parámetro de retorno. | Verificar la plantilla Recovery y completar recuperación real con el buzón autorizado. |
| AUD-03 | Aislada. Reanudación preparada mediante invitación válida vinculada al mismo correo y UUID confirmado. La prueba cubre expiración, reintento y correo distinto. | Revisar y aplicar SQL y publicar. Recuperar la cuenta pendiente y verificar que continúa con el mismo UUID. |
| AUD-04 | Aislada. Retornos estándares limpian tokens, códigos y errores antes de navegar. La app ofrece recuperación y preserva las rutas normales. | Verificar en alias Beta con navegador y PWA tras publicar. |
| AUD-05 | Evidencia real de la auditoría identifica el remitente predeterminado. Sus límites son dos correos por hora y destinatarios del equipo. | Verificar ajuste actual de SMTP. Para el piloto, evaluar Resend gratuito con dominio existente y comprobar recepción externa. |
| AUD-06 | El esquema de alta ordinaria sigue pendiente en Beta. La arquitectura documenta la concesión por rol al activar. | Probar tres altas ordinarias sin SQL manual. |
| AUD-07 | Preparados el ensayo contra Auth local y las plantillas para Mailpit. CLI 3.6.0 inicializa el proyecto local, pero este equipo carece de Docker o Podman disponibles. | Ejecutar el ensayo en un host aislado con contenedores y la prueba en el buzón real. |
| AUD-08 | Real. El catálogo confirma 17 funciones públicas privilegiadas ejecutables por anon. El inventario identifica consumidores backend. | Cotejar consumidores y preparar y ensayar una revocación granular antes del corte. |
| AUD-09 | Las identidades y sesiones paralelas continúan. Diseñada la convergencia por UUID, estado y emisor. | Migrar y verificar cuentas y capacidades contra una restauración. |
| AUD-10 | Siguen las guardas por rama, host y SHA para el proyecto compartido. | Retirar banderas solo tras consolidar permisos y separar escritores. |
| AUD-11 | La foto permanente sigue condicionada por el esquema y la bandera de invitados en `api/img.js`. | Separar foto de visibilidad y del alta, ensayar ACL y desplegar el esquema aprobado. |
| AUD-12 | Esta matriz distingue estado real, aislado y pendiente. Documentación de fases queda como histórico. | Actualizar la matriz funcional de Beta después de cada verificación real. |
| AUD-13 | El historial de migraciones sigue disperso. La nueva migración usa el directorio estándar y fue creada con CLI. | Reconciliar las versiones vivas sin volver a aplicar DDL existente. Ensayar desde copia. |
| AUD-14 | Sin nueva evidencia de uso real de las funciones sociales y de Bitácora citadas por la auditoría. | Validar en cuentas piloto. |
| AUD-15 | Continúa la protección de Auth y la reserva temporal propia. | Medir límites en la frontera y elegir un mecanismo sin enumeración. |
| AUD-16 | Se mantienen las guardas de origen y los controles de respuestas privadas. | Ensayar protección de framing y CSP en reporte, revisar recursos y migrar a aplicación gradual. |
| AUD-17 | La limpieza de retornos se concentra en `beta-access.js`. `main.js` conserva el estado histórico. | Extraer dominios tras estabilizar Auth y medir carga. |
| AUD-18 | Las rutas heredadas señaladas aún existen. | Ocultar operaciones 409 de la navegación activa con pruebas de enlaces y accesibilidad. |
| AUD-19 | Las imágenes siguen en PostgreSQL. Se definió el corte a Storage privado con controles de visibilidad. | Ensayar permisos, expiración, copia y preservación de originales. |
| AUD-20 | Real. 13 tareas activas y una histórica pausada. Melate depende del despliegue antiguo. | Sustituir resultados y demás consumidores por ventanas, verificar ciclos y autorizar cortes. |
| AUD-21 | Se conserva diagnóstico Web Push, registro Cron y GitHub Actions. | Registrar salida HTTP y efecto de cada escritor con alertas operativas verificadas. |
| AUD-22 | Real. 27 tablas con privilegios amplios a anon. Se conservan sus controles actuales. | Mapear accesos directos, ensayar mínimos permisos y medir regresiones antes de revocar. |
| AUD-23 | Renovación automática y cola huérfana siguen pendientes según el código del Service Worker. | Ensayar renovación real de un dispositivo y caducidad. |
| AUD-24 | Decisión actualizada. Un solo bot-apuestas al retirar Bitácora; la cafetería queda fuera. | Aislar roles, esquemas y credenciales dentro del proyecto. |
| AUD-25 | Aislada. Mensajes distinguen sesión previa, enlace consumido o vencido, invitación no disponible y alta incompleta, con acciones de recuperación. | Verificar texto y resultado con correo real. |
| AUD-26 | PR #11 sigue congelado en borrador. Se revisaron dependencias de portabilidad y se recomienda reutilizarlas después de identidad canónica. | Adaptar el contrato y revisar baja definitiva separada. |
| AUD-27 | El alias Preview y el procedimiento revisado siguen siendo la mejor opción de transición. | Evaluar proyecto Vercel dedicado cuando el dominio antiguo ya no tenga consumidores. |
| AUD-28 | El código antiguo de mascota permanece disponible en V1. | Retirar su ruta y revisar errores después del corte, conservando los datos. |
| AUD-29 | Sigue pendiente la configuración de contraseñas filtradas y la extensión de red. | Revisar plan de Auth y mover la extensión en un ensayo, antes de cualquier corte. |
| AUD-30 | Persiste el almacén de sesiones antiguo. | Consolidar y probar purga de expiradas con revocación. |
| AUD-31 | Versión del shell incrementada para cambios de Auth. | Configurar versionado derivado del despliegue y purga del caché de contenido compartido. |
| AUD-32 | Las pruebas de Auth, PGlite y Chromium de la aplicación mantienen cobertura. | Integrar las pruebas visuales accesibles y fijar una instalación de navegador reproducible. |
| AUD-33 | Pantallas huérfanas de V1 inventariadas. Código estable archivado mediante una etiqueta. | Retirar de la carga inicial tras comprobar visuales y consumidores. |
