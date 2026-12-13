# Independencia de Telegram

| Área | Ruta actual y dependencia | Estado y siguiente validación |
| --- | --- | --- |
| Identidad y autenticación | `web → Supabase Auth → nexo_v1_identidad` | Entrada, salida y sesión probadas en Beta. Comprobar entrega real de recuperación y caducidad con identidad de prueba. |
| Perfil y comunidad | RPC privadas de Nexo vía `web` | Capacidades individuales. Gestión y moderación social funcionan desde la web. |
| Notificaciones internas | Bandeja privada y avisos sociales de fase 5 | Lecturas y marcado propios. Los productores adicionales usan contratos dedicados y elección explícita. |
| Entrega Push de Nexo | `push_nexo`, `api/automatizacion`, `sw.js` | Canal independiente activo para luis. El propietario confirmó recepción física en su Galaxy S25+. |
| Resúmenes programados | `resumen-push` usa `/api/telegram`, `resumen-lunes` dispara el workflow histórico | `/api/automatizacion` tiene una entrada protegida para resúmenes. Falta separar el contenido de pantalla bloqueada, probar la entrega y aprobar el corte. |
| Resultados, pronósticos, Progol y respaldos | Cron, GitHub Actions y scripts Python | Progol escribe vía GitHub Actions y la API de Nexo. Su tarea histórica está pausada. Resultados, predicciones, calibraciones, exportaciones y respaldos conservan sus escritores anteriores y requieren cortes individuales. |
| Exportación | Historial personal en el navegador, archivo Gurú en workflow y generador mensual | El historial se descarga desde Nexo. El generador mensual ya acepta una entrada privada local para producir el Excel sin Telegram. Las tareas programadas conservan su transporte histórico. |
| Administración e invitaciones | Flujo separado de Beta privada | El alta y la revocación de nuevos invitados usan correo, registros privados y permisos propios. El permiso de invitador está concedido exclusivamente a `luis`. El alta permanece cerrada hasta verificar invitación y recuperación reales en un buzón externo autorizado. Los reportes siguen con la moderación social de Fase 5. |

Los nuevos mensajes Push deben usar un título genérico y un identificador opaco que abra contenido sujeto a sesión. Las cifras económicas y detalles privados se muestran tras desbloquear e iniciar sesión en Nexo. El resumen legado puede incluir importes. Su ruta y datos permanecen en el escritor histórico hasta que se verifique el reemplazo.

La autorización de Push necesita distinguir alta, baja, prueba, preferencias y entrega. La baja debe retirar la suscripción del dispositivo y el registro del servidor. La renovación y limpieza de endpoints expirados deben comprobarse con respuestas de cierre del proveedor y el mismo dueño del dispositivo. Para el silencio, la validación debe incluir intervalos que cruzan medianoche y la zona del usuario.

Web Push requiere contexto seguro y un Service Worker. El permiso se solicita con una acción deliberada. El Samsung Galaxy S25+ ya está confirmado. Queda pendiente verificar la recepción física en otros dispositivos, incluido iOS instalado y escritorio. [MDN Push API](https://developer.mozilla.org/docs/Web/API/Push_API), [WebKit Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).

Inicio, Deportes, Perfil, configuración, Bitácora, Comunidad y Laboratorio de la cuenta histórica funcionan en web con los permisos de Nexo. Las exportaciones y avisos automáticos de V1 conservan su transporte. Las cuentas invitadas de prueba acceden a Inicio, Deportes, Melate, Progol, Perfil y Personalización. La migración de Bitácora propia ya está aplicada. En la rama de piloto, Comunidad reutiliza la identidad de Auth de cada invitado y respeta visibilidad y bloqueos. La activación espera la revisión del código, la entrega real del correo y la aprobación de las nuevas migraciones. La [matriz](MATRIZ-FUNCIONAL.md) detalla el alcance efectivo.

El corte se realiza por productor. Para revertir, desactivar solo el nuevo productor y recuperar el anterior después de confirmar que el primero dejó de escribir y enviar.
