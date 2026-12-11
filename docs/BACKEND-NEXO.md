# Backend de Nexo Beta

`/api/web` separa la beta de correo del modo de compatibilidad. Las cuentas nuevas verifican su correo en Supabase Auth. El primer inicio válido consume el cupo de invitación con una actualización atómica de PostgreSQL. El mapa interno `privado.nexo_cuentas` enlaza el UUID Auth con `public.usuarios.chat_id`. El servidor conserva los contratos de perfil, publicaciones, historias, Bitácora y preferencias del sistema anterior.

Las peticiones a la API privada y a `/api/img` se autorizan con una cookie del mismo origen. El navegador conserva solamente un marcador de sesión para el arranque. Las fotos y perfiles de publicaciones usan durante la transición el almacenamiento existente en las RPC. El bucket `nexo-imagenes` está preparado como privado y sin permisos de clientes. Su integración con un flujo de subida nuevo queda para el bloque social.

Las migraciones **exclusivas de Nexo** están en `supabase/beta/migrations/` y ordenadas por versión. El bootstrap exige un destino vacío y no se mezcla con `supabase/esquema.sql`, que contiene el plan de cron histórico. El segundo archivo agrega identidad, índices y bucket. `supabase/beta/ejemplos/demostracion.sql` solo añade una cuenta confirmada y contenido marcado como ficticio. Ninguna migración requiere copiar cuentas ni estadísticas de V1.

## Procesos

| Dependencia | Beta | Integración histórica |
| --- | --- | --- |
| Registro y recuperación | Correo, invitación y Supabase Auth | Comando del bot o invitación de Bitácora |
| Administración | `NEXO_ADMIN_ID`, secciones y RPC existentes con control de propietario | Configuración de V1 |
| Bandeja y dispositivos | `notif`, Web Push y VAPID del entorno. Preferencias y silencio existentes | Telegram puede seguir entregando avisos de V1 |
| Melate | Consulta histórica existente. Escrituras por POST con clave de tareas | Cron y rutas de Bitácora |
| Progol | `python progol.py --nexo-beta` con URL de Preview y clave de tareas | Script y workflow actuales |
| Resultados, alertas y Gurú | API, pantallas y datos compatibles. La programación nueva queda pendiente | `.github/workflows/`, `bot_apuestas.py`, `resultados.py`, `pronosticos.py` y Supabase pg_cron |

Los modelos y fuentes permanecen: Dixon-Coles, Elo, xG, registro histórico, Melate, Progol y el evaluador de Brier, Log Loss y calibración. El seed no crea resultados deportivos. La beta obtiene los datos de proveedores permitidos y muestra un estado sin datos si aún no se ha importado un concurso oficial. La revisión de redistribución y uso de créditos sigue en [Arquitectura](ARQUITECTURA-NEXO.md).
