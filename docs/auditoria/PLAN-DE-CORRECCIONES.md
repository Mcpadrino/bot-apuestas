# Plan de correcciones

SHA de referencia: `654a539`. Fecha: 13-12-2026. Este plan no se ha ejecutado. Cada paso que toca Supabase, Vercel o datos reales requiere autorización explícita del propietario.

## 1. Secuencia recomendada

### Fase 0 — Inmediata (configuración, sin código; requiere al propietario)

Plazo crítico: la invitación de prueba vence el **14-12-2026 a las 20:03 UTC**.

1. **AUD-01** Corregir *Site URL*, *Redirect URLs* y plantillas de Invite, Recovery y Confirm signup en Supabase Auth.
2. **AUD-02** Probar recuperación con el buzón de prueba y rescatar la cuenta invitada (procedimiento en AUDITORIA-INTEGRAL §4.7).
3. Congelar el PR #11 (AUD-26) y cualquier funcionalidad nueva.
4. Activar la protección de contraseñas filtradas (AUD-29).

### Fase 1 — Necesarias para la beta privada (código + configuración)

Orden por dependencias:

1. AUD-04 Manejo de retornos de Auth en el frontend.
2. AUD-03 y AUD-25 Activación recuperable, reinvitación y mensajes de error.
3. AUD-05 SMTP propio.
4. AUD-07 Prueba de humo real de Auth (proyecto Supabase de pruebas o buzón controlado).
5. AUD-06 + AUD-09 Identidad canónica y roles (refactor parcial con compatibilidad).
6. AUD-11 Reparar `/api/img?post=` y alinear código con el esquema.
7. AUD-18 Retirar de la navegación rutas que devuelven 409.
8. AUD-12 + AUD-13 Documentación honesta y migraciones registradas.
9. AUD-15 Limitación de frecuencia en acceso, recuperación y alta.
10. AUD-21 Observabilidad mínima (alerta de fallos de Cron y de la cola Push).
11. AUD-23 Renovación de suscripciones Push.

Criterio de salida de la Fase 1: tres personas externas completan alta, bienvenida, publicación, comentario, Bitácora propia, Push y recuperación de contraseña **en el despliegue real**, sin SQL manual, y queda registrada la evidencia A.

### Fase 2 — Antes de un lanzamiento público

AUD-08, AUD-10, AUD-16, AUD-17, AUD-19, AUD-20, AUD-22, AUD-24, AUD-27, exportación y borrado de cuenta, dominio propio, planes de pago, copias con restauración probada.

### Fase 3 — Mejora continua

AUD-14 (adopción real), AUD-28, AUD-30, AUD-31, AUD-32, AUD-33.

## 2. Fichas de hallazgos

### AUD-01 — La activación de invitaciones es imposible por la configuración de Supabase Auth

- **Prioridad:** P0. **Estado:** confirmado.
- **Descripción:** el correo de invitación lleva a `GET /auth/v1/verify` con `redirect_to=http://localhost:3000`. Supabase consume el token y redirige a `localhost`.
- **Evidencia:** A. `edge_logs` 13-12-2026 20:14:28 UTC (`/auth/v1/verify`, `type=invite`, 303, `redirect_to=http://localhost:3000`, *referer* de la app de Gmail en Android); `auth_logs` `user_signedup` con `login_method: implicit`; `auth.users` confirmado; 0 filas en `privado.nexo_beta_invitados`; invitación preparada sin usar; sesión de Auth abierta.
- **Archivo:** configuración de Supabase Auth (fuera del repositorio). Relacionados: `telegram/lib/invitados.js:41`, `docs/ONBOARDING-BETA.md`.
- **Pasos de reproducción seguros:** en el panel de Supabase, abrir **Authentication → URL Configuration** y **Email Templates → Invite user**: comprobar *Site URL* y si la plantilla usa `{{ .ConfirmationURL }}`. No hace falta enviar ningún correo.
- **Impacto:** nadie puede entrar como invitado.
- **Causa raíz confirmada:** *Site URL* por defecto, alias Beta ausente de *Redirect URLs* y plantilla Invite predeterminada.
- **Corrección propuesta:**
  1. *Site URL* = `https://bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app`.
  2. *Redirect URLs*: añadir `https://bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app/**`.
  3. Plantilla Invite: enlace `{{ .SiteURL }}/#auth=activar-invitado&codigo={{ .TokenHash }}`.
  4. Plantilla Reset password: `{{ .SiteURL }}/#auth=restablecer&codigo={{ .TokenHash }}`.
  5. Plantilla Confirm signup: `{{ .SiteURL }}/#auth=confirmar&codigo={{ .TokenHash }}`.
  6. Plantillas en español con el nombre de Nexo, sin datos privados.
- **Dependencias:** ninguna.
- **Riesgo de aplicar:** bajo. La Bitácora V1 y el bot no usan Supabase Auth para sus usuarios. Cambiar la *Site URL* afecta solo a correos de Auth. Revertir es inmediato.
- **Prueba de aceptación:** con el buzón de prueba, crear una invitación, abrir el enlace desde el móvil, elegir contraseña, completar la bienvenida y ver una fila nueva en `privado.nexo_beta_invitados` y una sesión en `privado.nexo_beta_sesiones`. Registrar hora y captura (evidencia A).

### AUD-02 — Recuperación y confirmación de correo dependen de la misma configuración

- **Prioridad:** P1. **Estado:** hipótesis de alta confianza.
- **Descripción:** `resetPasswordForEmail` se llama sin `redirectTo` (`telegram/lib/beta-auth.js:147`); el enlace depende de la *Site URL* y de la plantilla Recovery, no observada.
- **Evidencia:** *Site URL* = `localhost:3000` (A). No se encontró ningún correo de recuperación en los registros revisados. `docs/MATRIZ-FUNCIONAL.md` declara la entrega pendiente.
- **Pasos seguros:** revisar la plantilla Reset password en el panel.
- **Impacto:** si el propietario olvida su contraseña, no puede recuperarla desde Nexo.
- **Corrección:** la misma de AUD-01, más `redirectTo` explícito en el código.
- **Dependencias:** AUD-01.
- **Riesgo:** bajo.
- **Aceptación:** correo de recuperación recibido en un buzón externo; el enlace abre el diálogo «Elige una contraseña nueva»; tras guardar, las sesiones anteriores dejan de funcionar.

### AUD-03 — La activación no es recuperable y la reinvitación falla en silencio

- **Prioridad:** P1. **Estado:** confirmado.
- **Descripción:** (a) `nexo_activar_invitado` consume el token con `verifyOtp` antes de comprobar `guestMayEnroll` y `comprobar_alta`, y antes de cambiar la contraseña; (b) `requestInvitation` responde 202 sin enviar ni preparar cuando Auth devuelve `email_exists`; (c) `preparar` exige `invited_at` y que la invitación no esté preparada para otro UUID.
- **Evidencia:** código `telegram/lib/beta-auth.js:121-135`, `telegram/lib/invitados.js:41-46`, acción `preparar` en `supabase/fase8/migrations/20261213074000_nexo_fase8_beta_invitaciones.sql`. Estado real de la cuenta invitada (A).
- **Pasos seguros:** en PGlite (`tests/migracion-v1-db.test.js`) o con *fixtures*: invitar, simular `email_exists` y comprobar que la invitación queda sin preparar y la respuesta es 202.
- **Impacto:** cuentas atrapadas; soporte manual sobre `auth.users`.
- **Causa:** el flujo asume que la primera verificación siempre termina bien.
- **Corrección:**
  - Validar la invitación por correo **antes** de enviar el enlace y tratar la activación como idempotente: si el correo ya está confirmado y la invitación está preparada para ese UUID, permitir completar con un enlace de recuperación generado por `admin.generateLink({ type: "recovery" })`.
  - En `email_exists`, si el usuario de Auth existe sin identidad Nexo, preparar la invitación para ese UUID y enviar un enlace de tipo `recovery` o `magiclink`.
  - Registrar el motivo concreto del fallo en la auditoría administrativa.
- **Dependencias:** AUD-01, AUD-05.
- **Riesgo:** medio (cambia la lógica de alta). Cubrir con pruebas de integración reales.
- **Aceptación:** con un correo ya existente en Auth, el administrador reinvita y la persona entra; con un fallo forzado tras `verifyOtp`, la persona puede completar el alta con un segundo enlace.

### AUD-04 — El frontend ignora los retornos estándar de Supabase Auth

- **Prioridad:** P1. **Estado:** confirmado.
- **Descripción:** `bindBetaAccess` solo entiende `#auth=…&codigo=…`. No trata `#access_token=…`, `#error=…&error_code=otp_expired` ni `?code=`. `main.js:6395` toma cualquier fragmento como vista.
- **Archivo:** `telegram/app/beta-access.js:5-9`, `telegram/app/main.js:6395`.
- **Pasos seguros:** abrir el alias local con `#error=access_denied&error_code=otp_expired`: no aparece ningún mensaje.
- **Impacto:** el usuario no recibe explicación; los tokens pueden quedar en la URL e historial.
- **Corrección:** borrar siempre del URL cualquier parámetro de Auth; mostrar mensajes para `otp_expired`, `access_denied`; si llega `access_token`, descartarlo y ofrecer «Solicitar un enlace nuevo».
- **Dependencias:** ninguna.
- **Riesgo:** bajo.
- **Aceptación:** prueba de navegador con cada variante; el fragmento desaparece y se muestra un mensaje accionable.

### AUD-05 — SMTP por defecto de Supabase

- **Prioridad:** P1. **Estado:** remitente confirmado; restricción según documentación del proveedor.
- **Evidencia:** `auth_logs` `mail.send` desde el dominio de correo por defecto de Supabase (A).
- **Impacto:** los invitados externos no recibirán correos; límite horario muy bajo.
- **Corrección:** configurar SMTP propio en **Authentication → Emails → SMTP Settings**. Opciones gratuitas a evaluar (confirmar límites vigentes): proveedor transaccional con plan gratuito y dominio verificado; SMTP de un buzón personal con contraseña de aplicación para menos de diez invitados. Configurar SPF y DKIM si hay dominio.
- **Dependencias:** decisión del propietario sobre dominio y proveedor.
- **Riesgo:** bajo. Coste: cero con plan gratuito; un dominio cuesta poco al año.
- **Aceptación:** invitación y recuperación entregadas en buzones de Gmail y Outlook externos, fuera de la carpeta de spam.

### AUD-06 — Incorporar un usuario exige permisos manuales

- **Prioridad:** P1. **Estado:** confirmado.
- **Evidencia:** 19 filas en `privado.nexo_fase5_permisos`, 6 en `nexo_fase8_bitacora_permisos`, 4 en `nexo_fase8_interaccion_permisos`, todas de una sola cuenta; `nexo_beta_bitacora_permisos` 0; banderas de invitados ausentes.
- **Impacto:** cada alta exige SQL; errores humanos; no escala.
- **Corrección:** modelo de roles (ver SEGURIDAD-Y-ARQUITECTURA §4.1). Fase intermedia aceptable: al activar un invitado, conceder automáticamente el conjunto `miembro` en las tablas existentes dentro de la misma transacción de `activar`.
- **Dependencias:** AUD-01, AUD-03.
- **Riesgo:** medio. Requiere migración con reversión y pruebas de acceso cruzado.
- **Aceptación:** un invitado activado publica, comenta, sigue y usa su Bitácora sin ninguna intervención manual.

### AUD-07 — Pruebas de Auth y extremo a extremo completamente simuladas

- **Prioridad:** P1. **Estado:** confirmado.
- **Evidencia:** `tests/beta-auth.test.js`, `tests/beta-private-auth.test.js` (sustituyen `fetch`); `tests/migracion-v1-db.test.js:45-46` (`auth.users` mínimo en PGlite); 83 rutas interceptadas en `tests/nexo.test.js`.
- **Impacto:** 50/50 en verde con el alta rota en producción.
- **Corrección:** (1) prueba de humo manual guiada y registrada tras cada cambio de Auth; (2) proyecto Supabase de pruebas gratuito o Supabase CLI local con GoTrue e Inbucket/Mailpit para probar plantillas y enlaces reales en CI; (3) lista de verificación manual obligatoria de la configuración de Auth (*Site URL*, *Redirect URLs*, plantillas y SMTP) antes de cada publicación que toque autenticación, porque el endpoint público `GET /auth/v1/settings` no expone esos valores.
- **Dependencias:** AUD-01.
- **Riesgo:** bajo.
- **Aceptación:** una prueba que sigue el enlace del correo real de Mailpit y termina con sesión Nexo.

### AUD-08 — Funciones heredadas abiertas a `anon` con clave maestra compartida

- **Prioridad:** P1 (lanzamiento público); P2 para la beta privada. **Estado:** confirmado.
- **Evidencia:** advisor `anon_security_definer_function_executable` (17 funciones); fuente de `public.web` y `public.admin`; `privado.secretos` con 3 filas.
- **Archivo:** `supabase/esquema.sql`; funciones `public.*` con `p_clave`.
- **Impacto:** compromiso total de datos V1 si la clave se filtra por cualquiera de los cinco sistemas que la guardan.
- **Corrección:** `REVOKE EXECUTE … FROM anon, authenticated` en las 17 funciones y llamar con `service_role` desde el servidor; comparar la clave con `extensions.digest` y longitud fija; mover los secretos a Supabase Vault; rotar la clave del bot y el token de GitHub tras el cambio.
- **Dependencias:** inventario de consumidores (bot, Actions, Vercel producción y Beta).
- **Riesgo:** medio-alto: puede romper el bot si algún consumidor usa la clave pública. Ejecutar en ventana controlada con reversión (`GRANT` de vuelta).
- **Aceptación:** `/rest/v1/rpc/web` con la clave pública devuelve 401/404; el bot y los *workflows* siguen funcionando un ciclo completo.

### AUD-09 — Tres modelos de identidad y tres almacenes de sesión (P2)

- **Evidencia:** `public.usuarios`, `privado.nexo_v1_cuentas` + `nexo_v1_sesiones`, `privado.nexo_beta_invitados` + `nexo_beta_sesiones`; ramas en `telegram/api/web.js:148-180`.
- **Corrección:** identidad canónica (§4.1 de SEGURIDAD-Y-ARQUITECTURA). **Riesgo:** medio. **Aceptación:** una sola función resuelve sesión → `auth_id` → rol.

### AUD-10 — Proliferación de banderas y vinculación de SHA y host (P2)

- **Evidencia:** 30 variables `NEXO_*`; 15 banderas activas; `lib/runtime.js:35-50`; `scripts/publicar-nexo-beta.ps1`.
- **Corrección:** banderas por producto con fecha de retirada; eliminar `NEXO_V1_COMMIT` al pasar a un proyecto Vercel con dominio de producción. **Riesgo:** medio. **Aceptación:** publicar un cambio no exige editar variables.

### AUD-11 — Regresión de fotos de publicaciones y código por delante del esquema (P2)

- **Evidencia:** `telegram/api/img.js:32` (introducido en `654a539`); `privado.nexo_fase5_publicaciones` sin columna de foto; la acción `foto` no existe en la BD.
- **Pasos seguros:** `GET /api/img?post=<uuid>` con sesión del propietario → 404.
- **Corrección:** no condicionar la lectura del propietario a la bandera de invitados; no desplegar código que llame a acciones de una migración no aplicada, o devolver un estado explícito. **Aceptación:** prueba que ejecuta la API contra el esquema realmente aplicado.

### AUD-12 — Documentación obsoleta y afirmaciones sin respaldo (P2)

- **Evidencia:** SHA `55b7235` en `docs/MATRIZ-FUNCIONAL.md` y `docs/ONBOARDING-BETA.md`; «foto» y «Operativa» sin datos; recuentos de Cron distintos según el documento.
- **Corrección:** una sola fuente de verdad (`docs/auditoria/MATRIZ-FUNCIONAL-VERIFICADA.md` o sucesora) con columna de evidencia A–E y fecha; marcar los documentos de fase como históricos. **Aceptación:** cada estado «Operativa» enlaza a su evidencia A.

### AUD-13 — Historial de migraciones incompleto (P2)

- **Evidencia:** `list_migrations` (20 versiones; faltan fase 5, 7, Bitácora, interacciones, Push base, consulta V1 y base Beta; versiones que no coinciden con los archivos).
- **Corrección:** generar un volcado del esquema actual (`supabase db dump --schema public,privado`) como línea base versionada y aplicar las próximas migraciones solo con `apply_migration`/CLI. **Riesgo:** bajo (solo lectura para el volcado). **Aceptación:** `supabase db reset` en local reproduce el esquema real.

### AUD-14 — Funciones «operativas» sin uso real (P2)

- **Evidencia:** 0 filas en publicaciones, comentarios, historias, Bitácora personal y perfiles sociales; Push solo pruebas.
- **Corrección:** el propietario crea su alias y usa cada función durante una semana; registrar evidencia A. **Aceptación:** cada función tiene al menos un uso real comprobado.

### AUD-15 — Sin limitación de frecuencia propia en acceso (P2)

- **Evidencia:** `telegram/lib/beta-auth.js:83-150`. Efecto por IP del servidor: hipótesis.
- **Corrección:** limitador por huella de correo e IP del cliente (`x-forwarded-for` de Vercel) en una tabla privada con ventana deslizante o Vercel WAF. **Aceptación:** 10 intentos fallidos en 10 minutos devuelven 429 sin afectar a otros usuarios.

### AUD-16 — Sin CSP ni protección contra *framing* (P2)

- **Evidencia:** `telegram/vercel.json` solo define `Referrer-Policy` y `X-Content-Type-Options`.
- **Corrección:** CSP con `default-src 'self'`, orígenes ESPN para imágenes, `frame-ancestors 'none'`; empezar en modo `Report-Only`. **Riesgo:** medio (puede romper recursos). **Aceptación:** cero violaciones en `Report-Only` durante una semana antes de aplicarla.

### AUD-17 — Frontend monolítico (P2)

- **Evidencia:** `telegram/app/main.js` 7.411 líneas, 534 KB.
- **Corrección:** extraer por ventana (Comunidad, Bitácora, Laboratorio, Configuración) sin cambiar el diseño; carga diferida del código V1. **Riesgo:** medio. **Aceptación:** misma batería de pruebas en verde y reducción del paquete inicial.

### AUD-18 — Rutas navegables con operaciones deshabilitadas (P2)

- **Evidencia:** `telegram/app/navigation.js` (`quiniela`, `retos`, `practica`, `opiniones`); respuestas 409 en `api/web.js`.
- **Corrección:** quitar de `GROUPS` y de menús en Beta; conservar datos. **Riesgo:** bajo. **Aceptación:** ninguna acción visible devuelve 409.

### AUD-19 — Imágenes en Postgres (P2)

- **Evidencia:** 0 *buckets*; imágenes en `data:` URL; `privado.nexo_fase5_medios` 184 KB con una cuenta.
- **Corrección:** Supabase Storage privado con URL firmadas de corta duración, antes de abrir fotos a invitados. **Aceptación:** subida y lectura de fotos sin crecimiento en tablas.

### AUD-20 — Dependencia de Telegram, Actions y del despliegue de producción (P2)

- **Evidencia:** inventario de Cron (SEGURIDAD-Y-ARQUITECTURA §6).
- **Corrección:** cortar por productor siguiendo `docs/PLAN-CORTE-AUTOMATIZACIONES.md`, empezando por resultados. **Aceptación:** con el bot detenido en una ventana de prueba autorizada, Nexo sigue mostrando resultados y avisos.

### AUD-21 — Observabilidad insuficiente (P2)

- **Evidencia:** `cron.job_run_details` marca éxito aunque falle la petición asíncrona; `net._http_response` se purga en horas; sin alertas.
- **Corrección:** tarea diaria que compruebe edad del último resultado, de la última fila Push terminada y de la última ejecución exitosa de cada *workflow*, y avise por Push al propietario. **Aceptación:** un fallo simulado genera aviso en menos de una hora.

### AUD-22 — Privilegios amplios en tablas públicas (P2)

- **Evidencia:** `GRANT` completos a `anon` y `authenticated` en 27 tablas.
- **Corrección:** `REVOKE ALL … FROM anon, authenticated` en tablas que solo usan RPC. **Riesgo:** medio (verificar que ningún cliente lee tablas directamente). **Aceptación:** el bot y la web siguen funcionando un ciclo completo.

### AUD-23 — Push sin renovación automática y con filas huérfanas (P2)

- **Evidencia:** sin `pushsubscriptionchange` en `telegram/sw.js`; fila de prueba del 13-12 05:54 UTC con `terminado=false` y 0 intentos.
- **Corrección:** manejar `pushsubscriptionchange` y reenviar la nueva suscripción con la sesión; cerrar filas cuyo dispositivo ya no existe. **Aceptación:** al revocar y renovar la suscripción, la siguiente notificación llega sin intervención.

### AUD-24 — Proyecto Supabase compartido (P2)

- **Corrección:** a medio plazo, proyecto Supabase propio para Nexo y lectura de V1 por exportación o *foreign data*. **Riesgo:** alto si se precipita; no antes de la beta.

### AUD-25 — Mensajes de error de activación ambiguos (P2)

- **Evidencia:** `telegram/lib/beta-auth.js:127`.
- **Corrección:** distinguir «enlace usado», «invitación vencida», «invitación revocada», «este correo no coincide», «alta cerrada», sin revelar existencia de cuentas a terceros. **Aceptación:** cada causa con su mensaje y su acción siguiente.

### AUD-26 — El PR #11 amplía funciones durante el bloqueo (P2)

- **Evidencia:** PR #11 añade `nexo_cuenta_datos`, una bandera nueva y una migración.
- **Corrección:** mantenerlo en borrador hasta cerrar la Fase 1. Reutilizar su exportación cuando exista la identidad canónica.

### AUD-27 — Beta servida como Preview con publicación manual (P2)

- **Evidencia:** `target: null`, `git.deploymentEnabled` desactivado para `nexo/beta`, script PowerShell.
- **Corrección:** ver AUD-10. Verificar el plan de Vercel y sus condiciones de uso comercial.

### AUD-28 — Error recurrente en el bot de producción (P3)

- **Evidencia:** Vercel *runtime errors*: `null value in column "usuario" of relation "mascota"`, 586 eventos, `telegram/lib/mas.js:233`.
- **Corrección:** validar el usuario antes de `jugar`. **Aceptación:** cero eventos en 7 días.

### AUD-29 — Contraseñas filtradas y `pg_net` en `public` (P3)

- **Corrección:** activar la protección en Auth (cambio de configuración, autorización del propietario); mover `pg_net` cuando se haga la migración de base.

### AUD-30 — Sesiones caducadas sin limpieza (P3)

- **Evidencia:** 33 sesiones V1, 7 vigentes.
- **Corrección:** limpieza diaria de `expira < now()`.

### AUD-31 — Service Worker con versión manual y caché sin purga (P3)

- **Evidencia:** `CACHE = "nexo-shell-19"`; caché `compartido` sin borrado.
- **Corrección:** versión derivada del SHA en la compilación; purgar `compartido` tras leerlo.

### AUD-32 — Pruebas visuales fuera de CI y versión de navegador (P3)

- **Evidencia:** `tests/visual/*.mjs` no se ejecutan en `.github/workflows/nexo-beta-ci.yml`; fallo local por versión de Chromium.
- **Corrección:** añadir accesibilidad al CI; fijar versión de Playwright.

### AUD-33 — Pantallas huérfanas y código V1 en el paquete principal (P3)

- **Evidencia:** `lol`, `juegos` en `index.html` sin ruta.
- **Corrección:** cargar V1 de forma diferida o retirarlo del paquete de Nexo.

## 3. Acciones que requieren autorización del propietario

- Cambiar *Site URL*, *Redirect URLs*, plantillas y SMTP de Supabase Auth.
- Activar la protección de contraseñas filtradas.
- Rescatar o eliminar la cuenta invitada de prueba.
- Elegir proveedor de correo y, en su caso, dominio.
- Aplicar cualquier migración o `REVOKE`, rotar claves.
- Cambiar banderas o variables de Vercel, crear un proyecto Vercel nuevo.
- Pausar o sustituir tareas Cron.

## 4. Acciones que Codex puede realizar de forma segura

En ramas nuevas desde `nexo/beta`, con PR y pruebas, sin tocar servicios reales:

- AUD-04, AUD-25, AUD-11, AUD-18, AUD-23 (código).
- AUD-03 (código y migración propuesta, sin aplicarla).
- AUD-15 (código y migración propuesta).
- Diseño de la migración de identidad canónica y roles (AUD-06/AUD-09) con reversión y pruebas en PGlite.
- Configurar Supabase CLI local con Mailpit para pruebas de Auth reales (AUD-07).
- Actualizar la documentación según AUD-12.
