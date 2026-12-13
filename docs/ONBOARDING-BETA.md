# Onboarding de Beta privada

La cuenta histórica sigue entrando con su identidad verificada. Las dos migraciones del PR #9 y la migración de administración del PR #10 están aplicadas en bot-apuestas. El permiso de invitador sigue concedido únicamente a `luis`. El Preview estable `654a539` separa administración, prueba para un solo buzón, alta y Comunidad. El alta del piloto y los permisos sociales de invitados siguen apagados.

## Alta e inicio de sesión

1. En **Perfil → Configuración → Administrar invitaciones**, una persona con permiso explícito genera un código de un uso vinculado al correo del invitado. La vigencia es de uno a siete días. El enlace se copia una vez desde el panel. El código viaja en el fragmento y la aplicación lo quita de la URL al abrir la página. La base conserva su huella. La lista informa estado y fechas sin devolver el correo ni el código.
2. El invitado introduce su correo y el código. El servidor compara sus huellas, reserva el cupo durante tres minutos y solicita a Supabase Auth un correo de invitación. El límite administrativo es de 15 invitaciones diarias por invitador. También se respetan los límites de Auth.
3. Desde el correo, el invitado verifica su identidad y elige una contraseña. La RPC vincula la cuenta de Auth invitada y confirmada, verifica vigencia y revocación y consume el código en la misma transacción en que crea la identidad de Nexo. La entrada y la recuperación reutilizan las credenciales de Supabase Auth.
4. La bienvenida pide nombre visible y privacidad. El equipo favorito y la experiencia visual son opcionales. Liquid, Obsidian, Nexo Editorial y Atmosphere usan el sistema visual aprobado. Al guardar lleva a Inicio.
5. El alcance inicial de invitados incluye Inicio, Deportes, Melate, Progol, Perfil y Personalización. Comunidad reutiliza el contrato social actual con cuentas de Auth invitadas. La Bitácora propia y la red social se habilitan por separado. Moderación y datos privados de otras cuentas siguen restringidos.

## Separación y administración

Las tablas de invitaciones, invitados, sesiones y auditoría viven en esquema privado con RLS y acceso de servidor. Las sesiones se validan por huella, caducidad, cuenta confirmada y estado activo. Las identidades invitadas carecen de vínculo en Bitácora V1. La API usa una lista explícita de operaciones y corta el flujo antes de las RPC históricas. Las capacidades iniciales son perfil, favorito y personalización.

El permiso de invitador se concede por separado en `privado.nexo_beta_invitadores`. El panel de piloto puede copiar enlaces, revocar invitaciones, listar el estado de las cuentas, revocar sesiones de Nexo y suspender o reactivar cuentas invitadas. La suspensión revoca sus sesiones. El registro muestra las últimas 50 acciones con tipo, fecha e identificador abreviado. En la base se conservan actor, objetivo, acción y fecha. Los reportes de Comunidad se gestionan desde el Perfil social mediante `social_moderar`, ya separado. Los invitados y los invitadores nuevos carecen de ese permiso automático.

## Activación y reversión

- La [migración de administración](../supabase/fase8/migrations/20261213162000_nexo_fase8_beta_administracion.sql) ya está aplicada. La [migración de Comunidad](../supabase/fase8/migrations/20261213163000_nexo_fase8_beta_social.sql) espera la verificación real del correo. Conserva las referencias históricas y aplica un cupo inicial de cinco identidades invitadas. Supabase Auth reporta `disable_signup=true`, Email activo y confirmación por correo requerida. Nexo corta el alta si Auth reabre el registro directo o falla la comprobación. [Opciones de acceso de Supabase Auth](https://supabase.com/docs/guides/auth/general-configuration)
- En Supabase Auth, verificar que el envío admite destinatarios externos. El SMTP predeterminado solo admite direcciones del equipo del proyecto y tiene un límite documentado de dos mensajes por hora. Usar un SMTP ya autorizado o solicitar aprobación de una configuración compatible con el presupuesto. No incorporar a invitados como miembros del proyecto de Supabase. [Configuración SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
- Configurar la plantilla Invite para que el enlace abra el alias Beta mediante el fragmento `#auth=activar-invitado&codigo={{ .TokenHash }}`. El código se quita del fragmento al abrir la página y se envía por POST. Revisar que recuperación y plantillas existentes mantengan sus rutas. Comprobar invitación, confirmación y recuperación en un buzón de prueba externo antes de invitar usuarios reales. [Plantillas de Auth](https://supabase.com/docs/guides/auth/auth-email-templates).
- En el SHA revisado del Preview de `nexo/beta`, habilitar `NEXO_FASE8_INVITACIONES=1` para administración. Para la prueba, definir temporalmente `NEXO_FASE8_BUZON_PRUEBA` con la dirección autorizada, sin habilitar `NEXO_FASE8_ALTAS_INVITADOS`. Crear una invitación para ese buzón y confirmar recepción, verificación y contraseña. Después ejecutar «Recuperar contraseña» para esa misma cuenta y confirmar que llega el segundo correo y que la sesión anterior caduca. No compartir los enlaces de Auth ni los códigos. La respuesta HTTP o el evento del proveedor por sí solos no prueban recepción en el buzón.
- Confirmados los dos correos, retirar `NEXO_FASE8_BUZON_PRUEBA`. Abrir el piloto con `NEXO_FASE8_ALTAS_INVITADOS=1` y habilitar `NEXO_FASE8_SOCIAL_INVITADOS=1` y `NEXO_FASE8_BITACORA_INVITADOS=1` solo cuando se aprueben sus migraciones, controles de altas y permisos ordinarios. Las capacidades de administración y moderación quedan reservadas a la autorización individual existente.

### Diagnóstico de correo

El ensayo real envió una sola solicitud al buzón autorizado y Auth preparó la identidad del invitado. La aceptación de la solicitud y la creación del registro preparado se registran por separado de la recepción en el buzón. La recuperación se solicita después de verificar el correo de esa identidad y elegir una contraseña.

El selector **Authentication → Email → SMTP Settings → Enable Custom SMTP** indica directamente si el proyecto usa el predeterminado. La API pública de Auth y el registro de invitación permiten verificar la solicitud, pero no exponen ese selector. Si aparece desactivado, el servicio predeterminado solo entrega a los correos del equipo del proyecto y permite dos mensajes por hora en todo el proyecto. El piloto requiere un SMTP capaz de entregar a destinatarios externos. [Configuración SMTP de Supabase](https://supabase.com/docs/guides/auth/auth-smtp)

Si ya hay un dominio propio disponible, el plan gratuito de Resend admite 100 envíos diarios y 3 000 mensuales. Verificar un subdominio remitente en Resend, generar una clave de envío y ponerla directamente en el SMTP de Supabase. Los parámetros son `smtp.resend.com`, puerto `465`, usuario `resend`, remitente del dominio verificado y nombre `Nexo`. Desactivar el seguimiento de enlaces en el proveedor para los mensajes de Auth. El piloto cabe con un límite bajo de envío en Supabase. [Cuotas de Resend](https://resend.com/pricing) · [Configuración SMTP de Resend](https://resend.com/changelog/smtp-service)

## Bitácora personal de invitados

La [migración adicional](../supabase/fase8/migrations/20261213075000_nexo_fase8_beta_bitacora.sql) conserva los registros existentes y reutiliza su implementación de altas, edición, resultados, archivo, movimientos y CSV. Valida la referencia a Supabase Auth en las dos tablas de Nexo que contienen titulares. La ruta histórica conserva su comprobación de sesión. La ruta de invitados resuelve al titular con su propia sesión, comprueba su estado y exige un permiso delegado.

La activación requiere una cuenta invitada aprobada, una fila activa en `privado.nexo_beta_bitacora_permisos`, capacidades ordinarias explícitas en `privado.nexo_fase8_bitacora_permisos` y `NEXO_FASE8_BITACORA_INVITADOS=1` en el Preview revisado. La migración deja vacía la autorización de invitados. No modifica las tablas de V1.

Para suspender únicamente la Bitácora de invitados, retirar la bandera o aplicar [la reversión de acceso](../supabase/fase8/desactivar-bitacora-invitados.sql). Quedan conservados los registros y la Bitácora histórica sigue operativa. Las pruebas en base aislada conservan las filas previas y comprueban acceso cruzado, suspensión e idempotencia. La prueba móvil verifica que las pantallas históricas quedan ocultas al entrar a la Bitácora de una cuenta invitada.

La prueba HTTP usa el cliente de Supabase Auth contra respuestas controladas. Comprueba error de correo, verificación por invitación, recuperación, revocación de sesiones y acceso posterior. La entrega a un buzón externo sigue pendiente.

## Primera invitación del piloto

Cuando el correo esté verificado y el alta habilitada, abrir **Perfil → Configuración → Administrar invitaciones**. Escribir el correo del invitado, elegir vigencia, generar y pulsar **Copiar enlace de invitación**. Compartir el enlace en privado. La persona abre Nexo, verifica su correo y establece su contraseña. Puede saltar la elección de equipo y experiencia. Un enlace revocado o caducado requiere una nueva invitación. Incorporar primero a tres personas y observar altas, uso de almacenamiento, cuota de correo y cola Push antes de llegar a cinco.

## Reversión y portabilidad

Para pausar altas, retirar `NEXO_FASE8_ALTAS_INVITADOS` y cualquier buzón de prueba. Las cuentas admitidas pueden iniciar sesión mientras esté habilitado el servicio de invitados. Para pausar sus escrituras y avisos, retirar las banderas de Comunidad y Bitácora y aplicar [la reversión de accesos](../supabase/fase8/desactivar-red-invitados.sql). Los datos, el historial del propietario y la auditoría se conservan.

La Bitácora propia ya exporta sus registros. La rama de portabilidad agrega una descarga JSON para cuentas invitadas con su identidad, preferencias, fotos, Bitácora, publicaciones, comentarios, historias, relaciones, reportes propios, avisos y nombres de dispositivos. Cada página resuelve al titular desde su sesión. Se omiten credenciales, correo de terceros, secretos de Push y reportes ajenos. La parte histórica conserva su exportación existente. La migración y la bandera `NEXO_FASE8_DATOS_INVITADOS` siguen pendientes en Beta.

La misma rama agrega solicitud y cancelación de eliminación con comprobación de contraseña. El panel de administración muestra la fecha de la solicitud. El borrado definitivo requiere revisar retención y relaciones compartidas, aislar las referencias a la identidad y aprobar su ejecución. Los resultados deportivos, el archivo de Bitácora V1 y las conversaciones de otras personas requieren preservación. La suspensión de cuentas y la revocación de sesiones siguen disponibles para contención administrativa.
