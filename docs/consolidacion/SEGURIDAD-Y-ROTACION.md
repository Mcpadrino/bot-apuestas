# Retirada de privilegios y rotación coordinada

La revisión se limita a bot-apuestas y al alias Beta aprobado. El diagnóstico de solo lectura reproduce las 17 firmas privilegiadas accesibles por `anon`. Las 27 tablas públicas con concesiones amplias se revisan según el rol y los consumidores directos. Toda revocación requiere autorización.

## Privilegios

1. Registrar firma exacta, rol real que llega a REST, operación y tarea que la usa. Distinguir llamada de navegador, servidor de Nexo, webhook de Telegram, Cron y GitHub Actions. Consultar registros sin obtener claves, tokens ni datos privados.
2. En una restauración aislada, trasladar cada consumidor necesario a un endpoint de servidor con una operación y credencial delimitadas. Mantener `search_path` fijo y comprobar el actor cuando hay datos de personas. Retirar permisos directos con una operación por firma, conservando las firmas necesarias de servicio.
3. Ensayar la denegación con los roles de base y repetir lecturas, publicaciones, Melate, Progol, resultados, cálculo estadístico, archivo y entrega privada. Registrar el GRANT exacto para volver. No deshabilitar RLS.
4. Antes del corte vivo, cotejar respaldo reciente, consumidores, reemplazos y un ciclo completo. Solicitar autorización por grupo de firmas y planificar primero las operaciones de solo lectura. La revisión de permisos de tablas no se mezcla con un cambio de escritor.

## Secretos por consumidor

| Secreto | Consumidores que comprobar | Orden de rotación |
| --- | --- | --- |
| Clave histórica compartida del bot | RPC antiguas, Vercel, scripts y Cron | Sustituir consumidores por credenciales de alcance estrecho. Verificar los pares de configuración activos. Revocar la anterior cuando los registros de uso y el ciclo real validen el reemplazo. |
| Clave de servicio de Nexo | Preview de `nexo/beta` y sus operaciones de servidor | Preparar la nueva en el gestor, Scope Preview y rama Beta. Publicar el SHA autorizado, probar Auth y operaciones y después revocar la anterior. |
| Token de Telegram | Webhook, resúmenes, scripts y avisos heredados | Migrar su uso como credencial de servicio antes de retirar el transporte. Mantener la reversión mientras haya consumidores. |
| Credencial de GitHub del despachador | Dispatch de Cron y workflows limitados | Separar acceso por escritor. Verificar destino, permisos y disparos de prueba. No mezclar con el cambio de horarios. |
| VAPID | Push de V1 y Nexo, suscripciones existentes | Inventariar suscripciones por clave pública. Planificar renovación con consentimiento y verificar recepción física en el nuevo canal antes de retirar la clave anterior. |
| SMTP de Gmail | Servicio de Auth | Guardar el secreto solo en Supabase. Para rotarlo, configurar el reemplazo, enviar y recibir un correo de prueba autorizado y después retirar la credencial anterior. |
| Contraseña de PostgreSQL | Operador y herramientas privadas de respaldo | Inventariar sesiones y automatizaciones. Tras rotar, comprobar una conexión TLS y generar un respaldo que pueda restaurarse. Nunca incluirla en archivos de control de versiones. |

El respaldo del corte documenta nombres, ámbitos y versión o fecha de cambio. Los valores permanecen en sus custodias. Volver a una versión anterior solo mientras siga autorizada. La rotación de una credencial inequívocamente comprometida tiene un procedimiento de incidente separado.
