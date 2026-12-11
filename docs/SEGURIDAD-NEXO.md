# Seguridad de Nexo Beta

El control de Preview exige autorización explícita por entorno, una referencia Supabase independiente, coincidencia exacta de URL y claves configuradas. Rechaza explícitamente el proyecto conocido de Bitácora. No se propagan las rutas Telegram a la beta habilitada. La base aislada conserva RLS y niega acceso directo de navegador a tablas y RPC privilegiadas. Las RPC que resuelven identidad están disponibles solo para `service_role` con `search_path` vacío. SQL de instalación usa parámetros para la credencial interna.

## Sesión e identidad

- Supabase verifica correo y contraseña. Se exige la asociación privada verificada o una invitación vigente. La sesión en PostgreSQL guarda la huella del token y expira a los siete días. Cierre administrativo y cambio de contraseña revocan sesiones.
- En beta, `__Host-nexo` usa Secure, HttpOnly, SameSite=Strict y Path=/, sin dominio compartido. Las solicitudes de escritura requieren POST JSON del origen, como control contra CSRF. No se acepta un bearer en el cuerpo en beta.
- Los códigos de correo son de un solo uso. Llegan en el fragmento, se retiran al abrir la página y se envían en el cuerpo de una solicitud explícita. La recuperación muestra una respuesta uniforme. Un código de recuperación no se convierte en una sesión de Nexo.
- Las imágenes requieren autorización y usan `no-store`. La sesión beta viaja en cookie del mismo origen. El modo anterior sigue usando Authorization, sin tokens en query. Los montos y el cobro del feed están ocultos salvo consentimiento.

## Datos, notificaciones y estado del riesgo

- El cache de PWA contiene rutas estáticas y excluye API. El destino de compartir conserva temporalmente el archivo que el usuario eligió, en un cache separado consumido por la aplicación.
- El sistema limita endpoints Push a proveedores conocidos en beta, verifica forma de las llaves, evita registrar cuerpos del proveedor y retira la suscripción local al cerrar sesión. Las tarjetas con cifras quedan fuera de las notificaciones Push de beta.
- La tarjeta usa Satori actualizado y Resvg directamente. El envoltorio empaquetaba una versión del renderizador y su actualización falló al cargar en Node. La API conserva el contrato PNG. `npm audit --omit=dev` se ejecutó sobre el nuevo lockfile.
- Antes de abrir altas públicas, quedan pendientes límites distribuidos por cuenta/origen, política de contenido, reportes, bloqueo, autorización de visibilidad en todas las vistas, límites de tamaño/píxeles, revisión de enlaces y un escaneo de ACL en el proyecto real. La beta opera por invitación. Los renderers nuevos de texto se mantienen en APIs seguras del DOM. El legado conserva renderers HTML y requiere una revisión campo por campo antes de abrir el producto.
- La recuperación y Auth se probaron a través del contrato HTTP del SDK con fixtures. La entrega de correo y Web Push requiere pruebas reales por dispositivo y proveedor.
