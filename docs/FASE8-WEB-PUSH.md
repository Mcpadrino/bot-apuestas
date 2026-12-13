# Fase 8C · Web Push de Nexo

El canal de Nexo usa el Service Worker del alias Beta y una cola privada. La integración de Telegram y las tareas programadas de Bitácora conservan sus rutas. El PR #6 activó la gestión de dispositivos y la entrega para la cuenta histórica de luis.

## Qué se implementó

- Alta y baja de hasta cinco dispositivos por cuenta, permisos solicitados con una acción del usuario, preferencias por tipo y horas de silencio con zona horaria. La baja borra las claves de la suscripción del módulo nuevo. Las respuestas 404 y 410 del proveedor retiran la suscripción expirada si coincide con la que se intentó enviar. El botón de alta permite registrar una nueva.
- La prueba inmediata y la programada se ejecutan desde el servidor. La programada usa una fecha a 30 segundos y puede enviarse con Nexo cerrado.
- Comentarios, respuestas, seguidores, solicitudes y aceptaciones proceden de la bandeja social existente. El trabajador reevalúa el bloqueo, la visibilidad, la lectura y las preferencias. Los identificadores de comentario, perfil y solicitud se resuelven tras iniciar sesión. El contenido privado se lee en la página, tras comprobar acceso al aviso.
- Los mensajes de pantalla bloqueada tienen texto genérico. No se incluyen autores, comentarios, importes ni datos del diario. El mismo aviso por dispositivo tiene una clave única. El trabajador reserva con bloqueo de fila, usa hasta tres intentos, reintenta fallos transitorios y usa un tema estable del proveedor para agrupar reintentos.

## Procedimiento de activación de Beta

1. Confirmar el proyecto Supabase bot-apuestas, el respaldo del Bloque B y los cambios posteriores. Aplicar [la migración aditiva de 8C](../supabase/fase8/migrations/20261212223347_nexo_fase8_push.sql). Comprobar RLS, los permisos exclusivos de `service_role`, el inventario previo y los 19+10 permisos de luis. La migración deja el acceso a Push vacío. Para el primer corte, crear una fila activa en `privado.nexo_fase8_push_cuentas` solo para la identidad histórica verificada de luis. Su lista de avisos empieza vacía.
2. Generar un par VAPID nuevo con el paquete `web-push` del repositorio. Capturar el objeto de `generateVAPIDKeys()` en memoria dentro de una sesión local, transfiérelo directamente a Vercel y descártalo de esa sesión. Evitar mostrar el objeto en consola, guardarlo en texto plano o reutilizar VAPID de Bitácora.
3. En Vercel, configurar solo Preview de `nexo/beta` con `NEXO_FASE8_PUSH_PUBLIC` y `NEXO_FASE8_PUSH_PRIVATE` como Sensitive. Generar un secreto independiente y aleatorio de al menos 32 bytes. Guardarlo como Sensitive `NEXO_FASE8_PUSH_JOB` también en esa rama y como secreto `nexo_fase8_push_job` en Vault de Supabase bot-apuestas para el trabajador. Las credenciales de acceso histórico se conservan.
4. Con aprobación del nuevo horario, crear una tarea dedicada `nexo-fase8-push` de un minuto. Su comando lee la clave desde Vault y solicita `POST https://bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app/api/automatizacion` con JSON `{"op":"nexo_push"}` y cabecera `x-nexo-push-job`. El comando de Cron contiene solo el nombre del secreto. Los doce Cron existentes permanecen activos. El trabajador lee la bandeja existente y solo escribe su cola, por lo que no duplica escritores de resultados ni de bandeja.
5. Activar `NEXO_FASE8_PUSH=1` para gestionar dispositivos y `NEXO_FASE8_PUSH_ENVIO=1` para programar y ejecutar envíos. Publicar el SHA aprobado mediante el [procedimiento Beta](NEXO-BETA.md). Comprobar que un host distinto, un SHA distinto, un usuario sin permiso y una solicitud de trabajador sin clave quedan bloqueados.

Para suspender la entrega, desactivar la tarea nueva y retirar `NEXO_FASE8_PUSH_ENVIO`. Para suspender también la gestión de dispositivos, retirar `NEXO_FASE8_PUSH` y aplicar [la reversión de capacidades](../supabase/fase8/desactivar-push.sql). Las preferencias, los dispositivos y los eventos ya registrados se conservan. Si cambia VAPID, los dispositivos deben suscribirse de nuevo.

## Prueba física

1. Abre [Nexo Beta](https://bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app) y entra en **Perfil → Configuración → Notificaciones**. Aplica la actualización si Nexo la ofrece.
2. Abre **Diagnóstico de este dispositivo**. Revisa el permiso, la coincidencia de la suscripción y la versión del Service Worker.
3. Fuera del horario de silencio, pulsa **Enviar notificación inmediata** o **Programar prueba en 30 segundos**. En la segunda opción, cierra Nexo tras ver la confirmación. Toca el aviso si llega. Espera dos minutos entre pruebas.

En Chromium, las comprobaciones de dispositivo y recepción usan un proveedor simulado. La suite PostgreSQL verifica la programación, deduplicación, silencio, aislamiento, resolución del destino y expiración. Falta recepción real en Samsung, Android, escritorio e iOS instalado. [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API), [Web Push en iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).

## Diagnóstico de la prueba del Galaxy S25+

La suscripción de Nexo apuntaba a Google FCM, con claves de cifrado registradas y zona `America/Mexico_City`. El silencio estaba desactivado. El 12 de diciembre de 2026, en hora de Ciudad de México, se observaron estos estados.

| Acción | Hora local | Resultado verificable |
| --- | --- | --- |
| Primera prueba | 23:54:54 | Vencía a las 23:55:09. El dispositivo renovó su suscripción a las 23:55:55. La cola excluyó el aviso de la suscripción anterior y registró cero intentos. |
| Segunda prueba | 23:58:00 | Estaba lista a las 23:58:15. Cron la tomó a las 23:59:00. La versión anterior registró un intento terminado sin conservar el código de respuesta de FCM. |
| Prueba directa posterior | 00:03:33 del día 13 | Se verificó el par VAPID y Google FCM devolvió HTTP 201 para la suscripción activa. La llegada al Service Worker del Samsung aún requiere comprobación. |

La [migración de diagnóstico](../supabase/fase8/migrations/20261213061000_nexo_fase8_push_diagnostico.sql) agrega datos de programación e intento a la cola y conserva las filas originales. El panel identifica la coincidencia de la suscripción del navegador mediante una huella. Presenta la hora y el resultado, incluido el código HTTP del proveedor cuando existe. El dispositivo distingue el evento `push`, la resolución de `showNotification` y la apertura. Solo se conserva localmente la última prueba con su identificador opaco, estado y hora. El Service Worker informa su versión por un canal de mensajes local.

**Enviar notificación inmediata** intenta la entrega desde el servidor en la misma acción. **Programar prueba en 30 segundos** deja la fecha en la cola e intenta despacharla en segundo plano en Vercel. Si el proceso de Vercel se interrumpe, el Cron de un minuto recoge la prueba pendiente. Los dos botones comparten un límite de dos minutos y respetan el horario de silencio. La cola expira las pruebas pendientes después de diez minutos.

Una aceptación HTTP del proveedor confirma que recibió el mensaje. El panel espera la información del Service Worker para confirmar la recepción local. Ver la alerta en Android requiere confirmación del propietario. [Protocolo Web Push](https://www.rfc-editor.org/rfc/rfc8030#section-5), [Evento push](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/push_event).

Para revertir el código, publicar un PR de reversión con el [procedimiento Beta](NEXO-BETA.md). El Cron original de Push y el contrato anterior siguen funcionando con las columnas añadidas. Los registros del diagnóstico se conservan.

## Resultados y noticias del equipo

El canal preparado entrega eventos sociales. Los avisos deportivos requieren un productor público adicional. Para resultados, usar el identificador estable del encuentro y del equipo del proveedor. El archivo histórico expone nombres y marcador, y su consumidor actual sigue en V1. Para noticias, usar el feed que ya sirve Nexo, asociar solo etiquetas verificadas al identificador de equipo y deduplicar por identificador del proveedor. Ninguno de los dos debe usar los avisos económicos heredados. Sus interruptores aparecerán cuando estén verificados y exista el productor activo.

La migración gradual de los escritores actuales sigue el [plan de corte](PLAN-CORTE-AUTOMATIZACIONES.md). Se requiere aprobación individual para cambiar sus entradas, horarios, destinatarios o credenciales.
