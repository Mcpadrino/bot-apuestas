# Arquitectura objetivo de Nexo

Nexo será el único producto activo. Se conserva bot-apuestas como proyecto Supabase y el alias Beta durante la transición. La etiqueta de Bitácora V1 sirve como referencia reproducible de la aplicación histórica. Las cuatro experiencias visuales y los estilos históricos siguen utilizando la misma aplicación.

## Identidad y autorización

`auth.users.id` es la identidad canónica. La tabla privada de cuentas propuesta guarda el estado `activa`, `suspendida` o `baja`, el perfil y un vínculo histórico opcional, único y restringido. El vínculo debe apuntar al titular original de Bitácora. Un alta ordinaria comienza sin vínculo.

El catálogo privado centraliza el rol y las capacidades. El servidor obtiene el rol de la base y nunca de metadatos editables. Miembro recibe perfil, Comunidad, Bitácora propia y avisos cuando se activen esos módulos. Moderador añade moderación. Administrador añade gestión de cuentas. Propietario añade permisos de infraestructura solo mediante una concesión explícita. Las excepciones históricas se cotejan por usuario y capacidad. La suspensión es un estado que invalida el acceso, incluidos los trabajos asíncronos, independientemente del rol.

Se mantiene la cookie `__Host-nexo`, HttpOnly, Secure y SameSite=Strict, la comprobación de origen y la huella de sesión revocable. El objetivo es un solo almacén de sesión. Reautenticar al cambiar de almacén evita copiar tokens viejos. Activación transaccional valida invitación, identidad verificada y cupo, y asigna ordinarios en la misma operación. Las RPC de servicio mantienen control de actor y titular.

El [diagnóstico de paridad](../../supabase/consolidacion/diagnostico-identidad.sql) coteja UUID compartidos, concesiones sin titular, cuentas suspendidas, roles elevados inesperados en invitaciones y firmas de las RPC heredadas. Su salida es agregada. Se ejecuta primero en modo de solo lectura y sirve de referencia para comparar el futuro catálogo central con los permisos efectivos de origen.

El [catálogo propuesto](../../supabase/consolidacion/catalogo-roles.sql) define el conjunto ordinario de Miembro y añade solo las capacidades específicas de Moderador, Administrador y Propietario. El ensayo compara la lista completa con las tres altas automáticas ficticias y detecta diferencias de permisos por capacidad. La asignación real sigue siendo responsabilidad de la activación transaccional. La instalación del catálogo como fuente única requiere comprobar cómo se traducen las excepciones del propietario y el vínculo histórico.

## Orden de simplificación de la configuración

1. Mantener las guardas actuales por host, rama, SHA y proyecto durante el piloto. Mantener la autorización en el servidor.
2. Consolidar las capacidades según el rol y comprobar paridad antes de dejar de consultar las tablas por fase. Asegurar que una suspensión invalida tanto la sesión como las mutaciones pendientes.
3. Cortar la emisión al almacén de sesiones único y requerir reautenticación. En el periodo de observación se miden las entradas por ruta antigua y se conserva el mecanismo de reversión del emisor.
4. Retirar primero las banderas de fase cuyo efecto se haya trasladado a la política de capacidades. Conservar banderas de producto para altas, Comunidad y avisos mientras requieran corte selectivo. Las credenciales, la autorización del destino y la comprobación de visibilidad conservan su alcance.

## Secuencia de integración

1. Estabilizar correo y sesión. La corrección de reanudación se apoya temporalmente en las invitaciones actuales.
2. Preparar el esquema canónico aditivo en una base aislada. Copiar y cotejar perfil, vínculo, concesiones y estados. Ensayar con tres invitados, propietario y roles administrativos ficticios.
3. Hacer que los dominios consulten una sola fuente de autorización. Mantener adaptadores de lectura históricos únicamente hasta comprobar equivalencia de datos y consumidores.
4. Cambiar la emisión a un solo almacén. La reversión reelige el emisor anterior y solicita iniciar sesión, sin copiar tokens.
5. Eliminar adaptadores, sesión paralela y banderas de transición cuando termine el seguimiento del corte y haya reversión ensayada. La retirada de la reanudación temporal exige que la nueva activación pueda recuperar el mismo UUID y reintentar sin perder invitaciones.

## API, imágenes y operación

Extraer autenticación, perfil, deportes, Comunidad, Bitácora, Laboratorio, avisos y administración por dominios a partir de las operaciones existentes. Conservar contratos estables y guardas del servidor. Extraer configuración por producto cuando se hayan inventariado sus consumidores. Las fotos deben migrar de bytea a Storage privado con política de propietario y comprobación de visibilidad por petición. Probar que una persona bloqueada pierde acceso y que un enlace firmado expira. Conservar originales históricos y reproducir huellas antes de cambiar lecturas.

Conviene reutilizar el proyecto Vercel durante el corte. Conserva el alias gratuito y evita duplicar variables o credenciales. Un proyecto dedicado ofrece separación de despliegues y permisos, pero añade configuración y exige audiencia, conectividad y entrega verificadas. Reconsiderarlo cuando el último consumidor de producción deje el dominio antiguo. La revisión obligatoria, el host y el SHA autorizados siguen vigentes mientras Beta comparta base con el sistema histórico.
