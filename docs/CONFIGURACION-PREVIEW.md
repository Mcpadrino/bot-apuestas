# Activar el acceso del propietario al Preview

El Preview puede abrirse en el teléfono y consultar marcadores sin cuenta. Para iniciar sesión debe existir la base de pruebas. Ambarcake usa el plan gratuito y ya tiene dos proyectos activos. Supabase cuenta las plazas gratuitas en todas las organizaciones donde el usuario es propietario o administrador. Para liberar una plaza, el propietario debe elegir un proyecto prescindible y comprobar su impacto. Nexo requiere un proyecto vacío y no reutiliza `bot-apuestas`. [Plan Free](https://supabase.com/docs/guides/platform/billing-on-supabase)

## Crear y preparar Supabase

1. En Supabase Dashboard, seleccionar la organización autorizada y crear `nexo-beta` en **Free**, únicamente si el panel confirma una plaza disponible. Guardar la contraseña de PostgreSQL en un gestor. Copiar la referencia del proyecto nuevo en **Settings → General**.
2. Desde `telegram/` ejecutar `npm ci` y `node tools/beta-keys.mjs`. Se genera `.env.nexo.local`, ignorado por Git. Abrirlo en privado. Contiene una clave de RPC, una clave de tareas y un par VAPID propios. No enviar su contenido por chat.
3. En Supabase abrir **Connect → Session pooler**. Copiar la cadena del proyecto nuevo. En redes con IPv6 también se puede usar Direct connection. Desde la raíz ejecutar:

   ```powershell
   uv run --with 'psycopg[binary]' supabase/beta/preparar.py --ref <referencia-del-proyecto-beta>
   ```

   El instalador pide por entrada oculta la conexión, la contraseña si falta y `BOT_CLAVE` del archivo privado. Usa TLS con verificación completa y aplica ambas migraciones en una transacción. Para una conexión que necesite CA explícita, indicar `sslrootcert` en la cadena usando el certificado del proyecto, disponible en Supabase. Si el instalador detecta una tabla histórica, aborta. [Conectar a PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres)
4. En **Authentication → URL Configuration** establecer **Site URL** con el alias HTTPS de Preview de la rama de integración, visible en Vercel. Habilitar Email y confirmación de correo. En **Email Templates**, usar estos enlaces dentro de los botones existentes:

   | Plantilla | Valor del enlace |
   | --- | --- |
   | Confirm signup | `{{ .SiteURL }}/#auth=confirmar&amp;codigo={{ .TokenHash }}` |
   | Reset password | `{{ .SiteURL }}/#auth=restablecer&amp;codigo={{ .TokenHash }}` |

   El correo por defecto de Supabase tiene destinatarios limitados, incluidos miembros autorizados del proyecto. Para beta, probar primero con el correo del propietario. Confirmar la política y la cuota antes de invitar externos. [Correo de Supabase Auth](https://supabase.com/docs/guides/auth/auth-smtp)
5. En **Authentication → Users → Add user**, crear una identidad para el correo privado del propietario. Guarda una contraseña larga aleatoria en su gestor. Si el propietario controla ese correo y configura su propia contraseña, puede marcar confirmación en el panel. Copiar el UUID mostrado en Authentication. Ejecutar el mismo instalador con `--demo <uuid>`. Solo si el correo está confirmado, crea el perfil **Nexo Demo · datos ficticios**, dos registros personales, una publicación, una historia y un aviso. El archivo SQL no incluye contraseñas. También se puede crear una identidad mediante el flujo de registro por invitación después de preparar la cuenta administradora.

## Vincular Vercel y entrar

6. En **Vercel → bot-apuestas-telegram → Settings → Environment Variables**, seleccionar **Preview** y limitar cada variable a **`nexo/fase4-integracion`**. Usar el nuevo proyecto en todas las claves Supabase. La clave `service_role` de la pestaña de claves JWT heredadas es la compatible con las RPC actuales y se guarda como Secret. [Variables por rama](https://vercel.com/docs/environment-variables#preview-environment-variables)

   | Variable | Procedencia |
   | --- | --- |
   | `NEXO_ISOLATED_PREVIEW` | Activar con `1` solo después de cargar las demás |
   | `NEXO_SUPABASE_REF`, `SUPABASE_URL` | Referencia y Project URL del proyecto nuevo |
   | `SUPABASE_KEY` | Clave `service_role` de Nexo únicamente. Nunca en el navegador |
   | `NEXO_AUTH_KEY` | Publishable key de Nexo |
   | `BOT_CLAVE` | Misma clave generada y cargada por el instalador |
   | `NEXO_ADMIN_ID` | Letra `w` seguida del UUID del dueño sin guiones |
   | `NEXO_JOB_KEY` | Clave local para tareas de Nexo |
   | `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` | Par nuevo, más un contacto del propietario `mailto:` |
   | `WEB_URL` | Alias HTTPS de la rama Preview |

   No configurar variables de Nexo en Production. El servidor comprueba que la URL corresponda a la referencia independiente. Las credenciales de Telegram se reservan para el proyecto histórico.
7. Redeploy en **Preview** del commit de integración. Abrir el alias de Preview en el teléfono, ingresar con el correo y la contraseña guardada en el gestor, aceptar los términos y activar las notificaciones desde Perfil. Usar **Olvidé mi contraseña** si se prefiere establecer una nueva mediante correo. Para probar iOS se requiere instalar la web en la pantalla de inicio. [Web Push en iOS y iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
8. Para alimentar Progol en la beta, configurar `NEXO_BETA_URL` con el Preview y `NEXO_JOB_KEY` en la sesión local sin imprimir la clave. Ejecutar `python progol.py --nexo-beta` con las dependencias del workflow `progol.yml`. Se consulta el proveedor real. El registro de Melate requiere un POST autenticado a `/api/melate?op=registro&juego=todos`. Los resúmenes aceptan un POST a `/api/automatizacion` con `op=resumen_push` en JSON. Los tres usan `x-nexo-job-key`.

## Revertir Preview

En Vercel se puede volver a desplegar el commit anterior como Preview o deshabilitar el backend de la rama retirando `NEXO_ISOLATED_PREVIEW` y desplegar de nuevo. Conservar el proyecto de datos aislado. Antes de cambiar esquema, crear una copia con las herramientas del proyecto y verificarla en otra instancia. Las migraciones agregan estructuras y el instalador revierte toda su transacción si falla. Para revertir código con datos ya creados, conservar las tablas y aplicar una migración correctiva revisada.
