# Ensayo de Auth local con Mailpit

En Windows con PowerShell 7 y Docker Desktop iniciado en modo de contenedores Linux, ejecuta desde la raíz `pwsh -NoProfile -File scripts/probar-nexo-auth-local.ps1`. El script prepara una instancia temporal con las tres plantillas, obtiene sus claves locales sin imprimirlas, ejecuta el ensayo y detiene solo su propio stack. `-SoloPreparar` genera y permite revisar la configuración sin Docker.

## Preparación manual

Usa un directorio local nuevo y descartable. Desde ese directorio ejecuta `npx --yes supabase init`. Copia `supabase/auth/templates/` a `supabase/templates/` dentro del directorio de prueba. Configura el stack generado para exponer solo servicios locales. En formato TOML, las secciones relevantes son estas.

```toml
[auth]
site_url = "http://127.0.0.1:3000"
additional_redirect_urls = ["http://127.0.0.1:3000/"]
enable_signup = false

[auth.email]
enable_signup = false
enable_confirmations = true
max_frequency = "1s"

[auth.email.template.invite]
subject = "Invitación a Nexo"
content_path = "./supabase/templates/invite.html"

[auth.email.template.recovery]
subject = "Recupera tu cuenta de Nexo"
content_path = "./supabase/templates/recovery.html"

[auth.email.template.confirmation]
subject = "Confirma tu correo en Nexo"
content_path = "./supabase/templates/confirmation.html"
```

Si CLI genera JSONC, usa las mismas claves en los objetos correspondientes. Conserva activado el receptor local y arranca `npx --yes supabase start` en ese directorio. Usa `npx --yes supabase status` para obtener URL y claves locales sin publicarlas. En el directorio `telegram` del repositorio, con dependencias instaladas, ejecuta `node tests/real-auth-local.mjs` con `NEXO_LOCAL_AUTH_KEY` y `NEXO_LOCAL_SERVICE_KEY`. Si cambian los puertos, define `NEXO_LOCAL_AUTH_URL`, `NEXO_LOCAL_SITE_URL` y `NEXO_LOCAL_MAILPIT_URL`.

La prueba exige destinos loopback, comprueba que el registro público esté cerrado e invita una cuenta ficticia por la API de administración. Lee el correo real de Mailpit, confirma, cambia la contraseña, verifica que el primer enlace no se reutiliza y repite con recuperación. Es una prueba del proveedor y las plantillas. Las transacciones Nexo de reanudación y permisos se verifican aparte en PostgreSQL aislado. [Supabase Auth y Mailpit](https://supabase.com/docs/guides/auth/testing-auth-flows) · [Plantillas locales](https://supabase.com/docs/guides/local-development/customizing-email-templates)
