# Handoff de consolidación

Punto de partida `nexo/beta@654a539`. La auditoría de referencia es [94801e1](https://github.com/Mcpadrino/bot-apuestas/tree/94801e1/docs/auditoria). [Estado de los 33 hallazgos](ESTADO-DE-AUDITORIA.md) · [Arquitectura objetivo](ARQUITECTURA-OBJETIVO.md) · [Plan de retirada](PLAN-RETIRADA-BITACORA.md)

## Reanudar acceso

1. En el proyecto bot-apuestas, fijar Site URL en el alias Beta exacto y permitir el destino del mismo origen con `/`. Mantener cerrado el registro público y Email verificado.
2. Instalar las plantillas de `supabase/auth/templates` en el Dashboard de Auth. El código en el fragmento es el TokenHash de un solo uso. La app limpia la URL y lo envía por POST. Los retornos estándar con tokens o PKCE se limpian y ofrecen recuperación, sin adoptar sesiones por URL.
3. La invitación real dejó el correo confirmado y pendiente de alta. Con las plantillas verificadas, solicitar recuperación para ese buzón autorizado. Si la invitación sigue vigente, el login completa el alta del mismo UUID. Si venció, crear y abrir una invitación nueva para ese correo después de publicar y aplicar la migración de reanudación. El servidor solo reasocia un UUID invitado y confirmado, nunca uno histórico o ya incorporado.
4. Probar recepción y uso de invitación y recuperación, incluyendo abrir dos veces el enlace y recuperar tras un fallo. Mantener apagadas altas generales. Instalar SMTP propio si se requiere entrega a externos. La auditoría encontró el remitente predeterminado. Resend gratuito es una opción si se dispone de dominio propio ya verificable. [SMTP de Supabase](https://supabase.com/docs/guides/auth/auth-smtp) · [Resend](https://resend.com/pricing)
5. Abrir beta privada solo tras tres incorporaciones autorizadas, aislamiento, permisos ordinarios y verificación funcional con evidencia real. No asumir entrega por HTTP 202.

El [ensayo de Auth local](../../supabase/auth/PRUEBAS-LOCALES.md) utiliza el receptor Mailpit y los mismos enlaces. La migración de reanudación se probó en PGlite. Su reversión operativa es revertir el código, publicar el PR de reversión y mantener la función sin consumidor. Para retirar la función tras la estabilización, comprobar que ya no se invoca. Las reasociaciones completadas y las invitaciones antiguas se preservan.

## PR #11

Mantenerlo en borrador. Tiene exportación, solicitudes de baja y un generador local de Excel útil. La exportación y la baja consultan identidad, perfiles y sesiones paralelos y añaden otra bandera. Reutilizar la lista explícita de datos, los controles de propietario y el cliente de descarga después de fijar el contrato canónico. Revisar por separado el generador para aprovecharlo sin incorporar la capa de identidad antigua. Evitar borrar cuentas reales hasta aprobar retención, pseudonimización y pruebas de reversión.
