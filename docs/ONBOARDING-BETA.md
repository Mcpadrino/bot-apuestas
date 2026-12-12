# Onboarding de Beta privada

La cuenta histórica entra por correo verificado y puede usar Inicio, Deportes y sus herramientas autorizadas sin elegir alias social. El formulario de alias aparece cuando la persona abre su perfil. El nombre visible y el alias son campos distintos.

La prueba aislada de invitaciones cubre correo verificado y un código con un uso. La migración de base aislada separa la comparación de invitaciones y los permisos de sus RPC. El Preview histórico sigue rechazando `registro`. Ese flujo necesita una adaptación y una aprobación específica antes de incorporar más cuentas al proyecto compartido.

## Secuencia propuesta

1. Aceptar una invitación vigente de uso limitado a través del servidor. Evitar confirmar si un correo ya tiene cuenta. Probar expiración, agotamiento, reintentos y concurrencia con datos falsos.
2. Confirmar el correo y vincular una identidad exclusiva de Nexo. La admisión debe conservar la vinculación histórica del propietario y dar acceso solo a los datos del nuevo titular.
3. Solicitar un nombre visible. Ofrecer equipo favorito y experiencia visual como opciones que se pueden omitir.
4. Llevar a Inicio. Pedir alias y privacidad únicamente al participar en Comunidad. El alias normaliza espacios exteriores y mayúsculas y valida disponibilidad de forma atómica al guardar. Esta comprobación no usa un buscador de perfiles privados.
5. Solicitar permiso Push al habilitar un aviso que la persona eligió. Mostrar dispositivo, tipo de aviso, silencio y cancelación.

## Permisos y retención

El servidor debe verificar al administrador y registrar quién emitió o cerró una invitación. Los nuevos usuarios reciben capacidades ordinarias explícitas y separadas de moderación. Los datos compartidos por el deporte y las estadísticas agregadas requieren una política distinta de los perfiles, medios, notificaciones y movimientos personales.

La exportación de cuenta completa y la eliminación requieren inventario y decisión de retención. Los resultados deportivos históricos se preservan. La retirada de datos propios necesita confirmar identidad, revocar sesiones, tratar reclamos de moderación conforme a la retención acordada y ensayar anonimización en una base de prueba. Deshabilitar altas mantiene el acceso de las cuentas existentes.
