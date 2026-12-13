# Independencia de Telegram

| Área | Ruta actual y dependencia | Estado y siguiente validación |
| --- | --- | --- |
| Identidad y autenticación | `web → Supabase Auth → nexo_v1_identidad` | Entrada, salida y sesión probadas en Beta. Comprobar entrega real de recuperación y caducidad con identidad de prueba. |
| Perfil y comunidad | RPC privadas de Nexo vía `web` | Capacidades individuales. Gestión y moderación social funcionan desde la web. |
| Notificaciones internas | Bandeja privada y avisos sociales de fase 5 | Lecturas y marcado ya separados. El origen de los eventos deportivos y de cuenta necesita contratos dedicados. |
| Entrega Push de Nexo | `push_nexo`, `api/automatizacion`, `sw.js` | El canal dedicado está activo para luis y el trabajador respondió en Beta. La recepción en un teléfono físico sigue pendiente. |
| Resúmenes programados | `resumen-push` usa `/api/telegram`, `resumen-lunes` dispara el workflow histórico | `/api/automatizacion` tiene una entrada protegida para resúmenes. Falta separar el contenido de pantalla bloqueada, probar la entrega y aprobar el corte. |
| Resultados, pronósticos, Progol y respaldos | Cron, GitHub Actions y scripts Python | Los productores y los envíos históricos comparten ejecución o credenciales. Separar la escritura de la entrega por tarea. |
| Exportación | Historial personal en el navegador y archivo Gurú en workflow | El historial se descarga desde Nexo. El archivo programado conserva su destino histórico. |
| Administración e invitaciones | Administración de cuentas heredada y flujo aislado de invitación | Mantener el cierre histórico de altas. Beta privada y moderación tienen permisos distintos. |

Los nuevos mensajes Push deben usar un título genérico y un identificador opaco que abra contenido sujeto a sesión. Las cifras económicas y detalles privados se muestran tras desbloquear e iniciar sesión en Nexo. El resumen legado puede incluir importes. Su ruta y datos permanecen en el escritor histórico hasta que se verifique el reemplazo.

La autorización de Push necesita distinguir alta, baja, prueba, preferencias y entrega. La baja debe retirar la suscripción del dispositivo y el registro del servidor. La renovación y limpieza de endpoints expirados deben comprobarse con respuestas de cierre del proveedor y el mismo dueño del dispositivo. Para el silencio, la validación debe incluir intervalos que cruzan medianoche y la zona del usuario.

Web Push requiere contexto seguro y un service worker. El permiso se solicita con una acción deliberada. En iOS y iPadOS 16.4 o posterior se comprueba en la app añadida a inicio. En Android y escritorio se verifica capacidad del navegador, permiso, ajustes del sistema y recepción en segundo plano. La suite actual cubre el contrato y el shell en Chromium. Queda pendiente la recepción física en los tres entornos. [MDN Push API](https://developer.mozilla.org/docs/Web/API/Push_API), [WebKit Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).

El corte se realiza por productor. Para revertir, desactivar solo el nuevo productor y recuperar el anterior después de confirmar que el primero dejó de escribir y enviar.
