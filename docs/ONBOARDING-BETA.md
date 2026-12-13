# Onboarding de Beta privada

La cuenta histórica sigue entrando con su identidad verificada. El ingreso por invitación se prepara como una vía adicional, con sesiones y datos separados. La migración de esta entrega está en revisión. Beta estable mantiene cerrado el registro.

## Alta e inicio de sesión

1. En **Perfil → Configuración → Administrar invitaciones**, una persona con permiso explícito genera un código de un uso vinculado al correo del invitado. La vigencia es de uno a siete días. El código se muestra una vez y se persiste su huella. La lista informa estado y fechas sin devolver el correo ni el código.
2. El invitado introduce su correo y el código. El servidor compara sus huellas, reserva el cupo durante tres minutos y solicita a Supabase Auth un correo de invitación. El límite administrativo es de 15 invitaciones diarias por invitador. También se respetan los límites de Auth.
3. Desde el correo, el invitado verifica su identidad y elige una contraseña. La RPC vincula la cuenta de Auth invitada y confirmada, verifica vigencia y revocación y consume el código en la misma transacción en que crea la identidad de Nexo. La entrada y la recuperación reutilizan las credenciales de Supabase Auth.
4. La bienvenida pide nombre visible y privacidad. El equipo favorito y la experiencia visual son opcionales. Liquid, Obsidian, Nexo Editorial y Atmosphere usan el sistema visual aprobado. Al guardar lleva a Inicio.
5. El alcance inicial de invitados incluye Inicio, Deportes, Melate, Progol, Perfil y Personalización. Comunidad, Bitácora, moderación y avisos de otras cuentas quedan bloqueados para invitados hasta que exista un contrato compartido con aislamiento verificado.

## Separación y administración

Las tablas de invitaciones, invitados, sesiones y auditoría viven en esquema privado con RLS y acceso de servidor. Las sesiones se validan por huella, caducidad, cuenta confirmada y estado activo. Las identidades invitadas carecen de vínculo en Bitácora V1. La API usa una lista explícita de operaciones y corta el flujo antes de las RPC históricas. Solo se entregan capacidades propias ordinarias de perfil, favorito y personalización.

El permiso de invitador se concede por separado en `privado.nexo_beta_invitadores`. El panel puede revocar invitaciones, listar el estado de las cuentas y suspender o reactivar cuentas invitadas. La suspensión revoca sus sesiones. Las acciones guardan actor, objetivo, acción y fecha. Los reportes de Comunidad se gestionan desde el Perfil social mediante `social_moderar`, ya separado. Los invitados y los invitadores nuevos carecen de ese permiso automático.

## Activación y reversión

- Probar primero la [migración](../supabase/fase8/migrations/20261213074000_nexo_fase8_beta_invitaciones.sql), la función de administración y el correo en un entorno controlado. Confirmar las políticas de Auth del proyecto y que el registro público permanezca cerrado.
- En Supabase Auth, verificar que el envío admite destinatarios externos. El SMTP predeterminado solo admite direcciones del equipo del proyecto y tiene un límite documentado de dos mensajes por hora. Usar un SMTP ya autorizado o solicitar aprobación de una configuración compatible con el presupuesto. No incorporar a invitados como miembros del proyecto de Supabase. [Configuración SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
- Configurar la plantilla Invite para que el enlace abra el alias Beta mediante el fragmento `#auth=activar-invitado&codigo={{ .TokenHash }}`. El código se quita del fragmento al abrir la página y se envía por POST. Revisar que recuperación y plantillas existentes mantengan sus rutas. Comprobar invitación, confirmación y recuperación en un buzón de prueba externo antes de invitar usuarios reales. [Plantillas de Auth](https://supabase.com/docs/guides/auth/auth-email-templates).
- Con autorización para el corte, aplicar la migración aditiva, conceder el permiso de invitador únicamente a la identidad aprobada y activar `NEXO_FASE8_INVITACIONES=1` en el Preview de `nexo/beta`. La migración no crea invitadores activos por defecto.
- Para pausar altas, desactivar los invitadores en su tabla privada. La comprobación de vigencia del invitador bloquea altas en curso y las cuentas activadas conservan el acceso. Para revertir el módulo entero, retirar la bandera y publicar el SHA revisado. Se conservan perfiles, auditoría y las sesiones históricas.

La exportación completa y la eliminación de cuenta requieren una política de retención y verificación adicional. Los resultados deportivos históricos se preservan.
