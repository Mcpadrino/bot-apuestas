# Estado de auditoría de Nexo

Referencia [94801e1](https://github.com/Mcpadrino/bot-apuestas/tree/94801e1/docs/auditoria). Beta comprobada `4872073` del PR #16. Las pruebas de la [rama de consolidación](../NEXO-HANDOFF-AUDITORIA.md) no implican publicación. «Real» indica observación de servicios activos. «Publicada» indica que el código o migración está en Beta. «Aislada» indica pruebas locales de código, PostgreSQL o navegador. Los 33 hallazgos se mantienen rastreables.

| Hallazgo | Estado y evidencia de esta iteración | Criterio pendiente |
| --- | --- | --- |
| AUD-01 | Real. La recuperación abrió el alias Beta desde un Galaxy S25+. Auth mantiene Email activo, verificación requerida y altas públicas cerradas. | Confirmar también un enlace nuevo de invitación cuando se autorice la prueba de tres invitados. |
| AUD-02 | Real. El propietario confirmó recuperación por correo, cambio de contraseña e inicio de sesión. Una cuenta invitada tiene la bienvenida completa. | Probar el ciclo con tres buzones autorizados. |
| AUD-03 | Reanudación publicada. El alta probada ya terminó. PGlite cubre vencimiento, reintento y correo distinto. | Reproducir una interrupción fuera de las pruebas aisladas. |
| AUD-04 | Publicado el saneamiento de enlaces. El PR también retiene el código en memoria al reintentar configuración después de un 503. | Probar pérdida de red con un enlace real. |
| AUD-05 | Real. El correo de recuperación enviado mediante Gmail SMTP llegó a la carpeta de spam del buzón autorizado. | Comprobar la entrega de las invitaciones del piloto y revisar la clasificación como spam antes de ampliar el alta. |
| AUD-06 | Aislada. Vista canónica y disparador de miembro con catálogo ordinario, capacidad y suspensión. Reversión probada. | Ensayar sobre una restauración, revisar cuentas históricas y aprobar el corte. |
| AUD-07 | Preparados el ensayo contra Auth local y las plantillas para Mailpit. CLI 3.6.0 inicializa el proyecto local, pero este equipo carece de Docker o Podman disponibles. | Ejecutar el ensayo en un host aislado con contenedores y la prueba en el buzón real. |
| AUD-08 | Real. 17 RPC privilegiadas. Ensayo local revierte y detecta pérdida de acceso del servicio. | Mapear consumidores por firma y ejecutar el ensayo en una restauración antes de solicitar revocaciones. |
| AUD-09 | Aislada. Se rechaza la identidad ambigua en la vista propuesta. En cliente se separan lecturas y se propagan cambios de sesión entre pestañas. | Migrar la resolución efectiva de cada API y retirar sesiones antiguas tras paridad. |
| AUD-10 | Siguen las guardas por rama, host y SHA para el proyecto compartido. | Retirar banderas solo tras consolidar permisos y separar escritores. |
| AUD-11 | Incorporado #13 al PR de revisión. Ruta y aislamiento probados localmente. | Beta necesita la migración social y pruebas reales de fotografías. |
| AUD-12 | Esta matriz distingue estado real, aislado y pendiente. Documentación de fases queda como histórico. | Actualizar la matriz funcional de Beta después de cada verificación real. |
| AUD-13 | El historial de migraciones sigue disperso. La nueva migración usa el directorio estándar y fue creada con CLI. | Reconciliar las versiones vivas sin volver a aplicar DDL existente. Ensayar desde copia. |
| AUD-14 | Sin nueva evidencia de uso real de las funciones sociales y de Bitácora citadas por la auditoría. | Validar en cuentas piloto. |
| AUD-15 | Límites por instancia y origen con identificadores resumidos en memoria. Recuperación del cupo probada. | Medir en Vercel y considerar una cuota distribuida antes de ampliar el piloto. |
| AUD-16 | El Preview de revisión devuelve DENY y configura restricciones de objetos, marcos y base. Se conserva la comprobación de origen. | Validar recursos y scripts antes de endurecer el resto de CSP. |
| AUD-17 | La limpieza de retornos se concentra en `beta-access.js`. `main.js` conserva el estado histórico. | Extraer dominios tras estabilizar Auth y medir carga. |
| AUD-18 | El PR aparta cuatro destinos bloqueados del menú de transición y conserva su resolución con aviso. | Comprobar favoritos y enlaces guardados en los dispositivos reales. |
| AUD-19 | Las imágenes siguen en PostgreSQL. Se definió el corte a Storage privado con controles de visibilidad. | Ensayar permisos, expiración, copia y preservación de originales. |
| AUD-20 | Real. 13 tareas activas y una histórica pausada. Se separó localmente el cálculo de propuestas de resultados y se cotejó con Beta usando entradas controladas. | Sustituir el transporte, ensayar idempotencia de escritura y ciclos reales, y autorizar cortes individuales. |
| AUD-21 | Se conserva diagnóstico Web Push, registro Cron y GitHub Actions. | Registrar salida HTTP y efecto de cada escritor con alertas operativas verificadas. |
| AUD-22 | Real. 27 tablas con privilegios amplios. Ensayo aislado de TRUNCATE, REFERENCES y TRIGGER con reversión. | Revisar acceso de filas, roles y consumidores en copia restaurada. |
| AUD-23 | Registro real anterior a la renovación excluido de la cola. PR con diagnóstico de cambio, renovación explícita y baja al salir. | Reprobar dispositivo renovado y evento social real. Decidir política de cierre de vencidos. |
| AUD-24 | Decisión actualizada. Un solo bot-apuestas al retirar Bitácora; la cafetería queda fuera. | Aislar roles, esquemas y credenciales dentro del proyecto. |
| AUD-25 | El acceso invitado se confirmó. El PR incorpora aviso de desconexión y reintento del retorno de correo. | Verificar enlaces caducados en el piloto. |
| AUD-26 | PR #11 sigue congelado en borrador. Se revisaron dependencias de portabilidad y se recomienda reutilizarlas después de identidad canónica. | Adaptar el contrato y revisar baja definitiva separada. |
| AUD-27 | El alias Preview y el procedimiento revisado siguen siendo la mejor opción de transición. | Evaluar proyecto Vercel dedicado cuando el dominio antiguo ya no tenga consumidores. |
| AUD-28 | El código antiguo de mascota permanece disponible en V1. | Retirar su ruta y revisar errores después del corte, conservando los datos. |
| AUD-29 | Sigue pendiente la configuración de contraseñas filtradas y la extensión de red. | Revisar plan de Auth y mover la extensión en un ensayo, antes de cualquier corte. |
| AUD-30 | Persiste el almacén de sesiones antiguo. | Consolidar y probar purga de expiradas con revocación. |
| AUD-31 | Beta incluye #16. El PR prepara shell 22, reintento de configuración y recuperación de conexión. | Validar instalación y actualización físicas. |
| AUD-32 | Pruebas locales de cuatro experiencias, diálogos, permiso denegado y retorno de red. Actions ejecuta la suite web y el Laboratorio. | Incorporar la matriz visual completa a CI tras revisar su consumo. |
| AUD-33 | Pantallas huérfanas de V1 inventariadas. Código estable archivado mediante una etiqueta. | Retirar de la carga inicial tras comprobar visuales y consumidores. |
