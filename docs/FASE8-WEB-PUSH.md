# Fase 8C · Web Push de Nexo

El canal de Nexo usa el service worker del alias Beta y una cola privada. La integración de Telegram y las tareas programadas de Bitácora conservan sus rutas. Esta entrega aún requiere aprobación para aplicar la migración, conceder acceso e iniciar un ciclo real.

## Qué se implementó

- Alta y baja de hasta cinco dispositivos por cuenta, permisos solicitados con una acción del usuario, preferencias por tipo y horas de silencio con zona horaria. La baja borra las claves de la suscripción del módulo nuevo. Las respuestas 404 y 410 del proveedor retiran la suscripción expirada si coincide con la que se intentó enviar. El botón de alta permite registrar una nueva.
- La prueba se programa como mínimo 15 segundos después de pulsar el botón. El trabajador toma el primer turno en que el dispositivo pueda recibir avisos fuera del silencio. Puede ejecutarse con Nexo cerrado porque la cola y la entrega son de servidor.
- Comentarios, respuestas, seguidores, solicitudes y aceptaciones proceden de la bandeja social existente. El trabajador reevalúa el bloqueo, la visibilidad, la lectura y las preferencias. Los identificadores de comentario, perfil y solicitud se resuelven tras iniciar sesión. El contenido privado se lee en la página, tras comprobar acceso al aviso.
- Los mensajes de pantalla bloqueada tienen texto genérico. No se incluyen autores, comentarios, importes ni datos del diario. El mismo aviso por dispositivo tiene una clave única. El trabajador reserva con bloqueo de fila, usa hasta tres intentos, reintenta fallos transitorios y usa un tema estable del proveedor para agrupar reintentos.

## Activación sujeta a aprobación

1. Confirmar el proyecto Supabase bot-apuestas, el respaldo del Bloque B y los cambios posteriores. Aplicar [la migración aditiva de 8C](../supabase/fase8/migrations/20261212223347_nexo_fase8_push.sql). Comprobar RLS, los permisos exclusivos de `service_role`, el inventario previo y los 19+10 permisos de luis. La migración deja el acceso a Push vacío. Para el primer corte, crear una fila activa en `privado.nexo_fase8_push_cuentas` solo para la identidad histórica verificada de luis. Su lista de avisos empieza vacía.
2. Generar un par VAPID nuevo con el paquete `web-push` del repositorio. Capturar el objeto de `generateVAPIDKeys()` en memoria dentro de una sesión local, transfiérelo directamente a Vercel y descártalo de esa sesión. Evitar mostrar el objeto en consola, guardarlo en texto plano o reutilizar VAPID de Bitácora.
3. En Vercel, configurar solo Preview de `nexo/beta` con `NEXO_FASE8_PUSH_PUBLIC` y `NEXO_FASE8_PUSH_PRIVATE` como Sensitive. Generar un secreto independiente y aleatorio de al menos 32 bytes. Guardarlo como Sensitive `NEXO_FASE8_PUSH_JOB` también en esa rama y como secreto `nexo_fase8_push_job` en Vault de Supabase bot-apuestas para el trabajador. Las credenciales de acceso histórico se conservan.
4. Con aprobación del nuevo horario, crear una tarea dedicada `nexo-fase8-push` de un minuto. Su comando lee la clave desde Vault y solicita `POST https://bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app/api/automatizacion` con JSON `{"op":"nexo_push"}` y cabecera `x-nexo-push-job`. El comando de Cron contiene solo el nombre del secreto. Los doce Cron existentes permanecen activos. El trabajador lee la bandeja existente y solo escribe su cola, por lo que no duplica escritores de resultados ni de bandeja.
5. Activar `NEXO_FASE8_PUSH=1` para gestionar dispositivos y `NEXO_FASE8_PUSH_ENVIO=1` para programar y ejecutar envíos. Publicar el SHA aprobado mediante el [procedimiento Beta](NEXO-BETA.md). Comprobar que un host distinto, un SHA distinto, un usuario sin permiso y una solicitud de trabajador sin clave quedan bloqueados.

Para suspender la entrega, desactivar la tarea nueva y retirar `NEXO_FASE8_PUSH_ENVIO`. Para suspender también la gestión de dispositivos, retirar `NEXO_FASE8_PUSH` y aplicar [la reversión de capacidades](../supabase/fase8/desactivar-push.sql). Las preferencias, los dispositivos y los eventos ya registrados se conservan. Si cambia VAPID, los dispositivos deben suscribirse de nuevo.

## Prueba física

Desde el Samsung, abrir **Perfil → Configuración → Notificaciones**, activar el dispositivo y aceptar el permiso. En un horario fuera del silencio, pulsar **Programar prueba**, confirmar que quedó programada, cerrar Nexo y esperar el siguiente ciclo. Al tocar el aviso debe abrirse Notificaciones. Si el aviso es social, debe abrir el comentario, respuesta, perfil o solicitudes correspondientes previa sesión. Confirmar también baja, reactivación y estado privado en pantalla bloqueada.

En Chromium, las comprobaciones de dispositivo y recepción usan un proveedor simulado. La suite PostgreSQL verifica la programación, deduplicación, silencio, aislamiento, resolución del destino y expiración. Falta recepción real en Samsung, Android, escritorio e iOS instalado. [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API), [Web Push en iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).

## Resultados y noticias del equipo

El canal preparado entrega eventos sociales. Los avisos deportivos requieren un productor público adicional. Para resultados, usar el identificador estable del encuentro y del equipo del proveedor. El archivo histórico expone nombres y marcador, y su consumidor actual sigue en V1. Para noticias, usar el feed que ya sirve Nexo, asociar solo etiquetas verificadas al identificador de equipo y deduplicar por identificador del proveedor. Ninguno de los dos debe usar los avisos económicos heredados. Sus interruptores aparecerán cuando estén verificados y exista el productor activo.

La migración gradual de los escritores actuales sigue el [plan de corte](PLAN-CORTE-AUTOMATIZACIONES.md). Se requiere aprobación individual para cambiar sus entradas, horarios, destinatarios o credenciales.
