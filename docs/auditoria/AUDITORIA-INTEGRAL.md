# Nexo — Auditoría integral independiente

Fecha de la auditoría: 13 de diciembre de 2026 (UTC).
Rama auditada: `nexo/beta`. SHA auditado: `654a539d953de8d7d385aa316a8c7a1caa4c3997`.
Despliegue Beta comprobado: `dpl_ANvefDXUqBhxbpJSMWAFJzhZdPFa`, estado `READY`, alias `bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app`, mismo SHA. `NEXO_V1_COMMIT` en Vercel coincide con ese SHA.
PR pendientes: #11 `nexo/fase8e-cuenta → nexo/beta` (borrador, portabilidad y solicitudes de baja) y #1 `mejoras-v2-juegos-personalizacion → main` (borrador histórico).

Documentos relacionados: [Matriz funcional verificada](MATRIZ-FUNCIONAL-VERIFICADA.md) · [Seguridad y arquitectura](SEGURIDAD-Y-ARQUITECTURA.md) · [Plan de correcciones](PLAN-DE-CORRECCIONES.md) · [Handoff para ChatGPT y Codex](HANDOFF-CHATGPT-CODEX.md)

---

## 1. Resumen ejecutivo

Nexo tiene una base defensiva seria en el servidor: las RPC nuevas solo las ejecuta `service_role`, RLS está activa en todas las tablas, la cookie de sesión es `__Host-`, `HttpOnly`, `Secure` y `SameSite=Strict`, hay comprobación de origen para mutaciones y las identidades invitadas no pueden alcanzar las rutas históricas. Las pruebas automatizadas pasan (50/50 en JavaScript y 2/2 en Laboratorio).

Aun así, **el producto no puede incorporar a una sola persona nueva de principio a fin**. La causa está confirmada con registros de Supabase Auth: el correo de invitación usa la plantilla por defecto, Supabase consumió el token mediante `GET /auth/v1/verify` y redirigió al navegador a `http://localhost:3000`, que es la *Site URL* por defecto del proyecto. La aplicación nunca recibió la activación. Ninguna prueba del repositorio podía detectarlo, porque todas sustituyen Supabase Auth por respuestas simuladas.

El problema de fondo es mayor que un fallo de configuración:

1. **La evidencia acumulada es mayoritariamente simulada.** Las funciones nuevas marcadas como «Operativa» en `docs/MATRIZ-FUNCIONAL.md` tienen **cero filas reales** en producción: publicaciones permanentes, comentarios, historias de Nexo, Bitácora personal y perfiles sociales. Solo se probaron con transacciones revertidas o *fixtures*. Push solo entregó notificaciones de prueba.
2. **El modelo de acceso no escala más allá del propietario.** Hay 30 variables `NEXO_*`, 15 banderas activas en Vercel, 29 capacidades individuales en tres tablas de permisos (todas de una sola cuenta), tres modelos de identidad y tres almacenes de sesión. Un usuario nuevo necesita SQL manual para cada capacidad.
3. **El sistema heredado sigue siendo el núcleo operativo.** 11 de las 14 tareas Cron dependen de GitHub Actions, del token del bot o del dominio de producción de Telegram. Una única clave compartida (`BOT_CLAVE`) abre 17 funciones `SECURITY DEFINER` ejecutables por `anon`.
4. **La documentación describe versiones anteriores** y contiene afirmaciones que el código o la base contradicen.

**Veredicto:** Nexo es hoy una aplicación personal funcional para su propietario con una capa social y de invitados preparada pero no comprobada en condiciones reales. No es todavía un producto multiusuario. No se recomienda reconstruirla. Se recomienda **congelar funcionalidades**, corregir la configuración de Auth, completar un alta real de extremo a extremo y simplificar identidad y permisos antes de invitar a nadie más.

Hallazgos: **1 P0, 7 P1, 19 P2, 6 P3** (33 en total).

---

## 2. Alcance, método y limitaciones

### 2.1 Qué se inspeccionó

| Fuente | Acceso | Uso |
| --- | --- | --- |
| Repositorio GitHub, ramas, PR | Lectura | Código, historial, diferencias entre `55b7235` y `654a539`, PR #11 |
| Vercel `bot-apuestas-telegram` | Lectura mediante API | Despliegues, alias, nombres de variables (sin valores sensibles), protección de despliegues, errores en tiempo de ejecución de 7 días |
| Supabase `bot-apuestas` | Solo `SELECT` agregados y *advisors* | Funciones, privilegios, RLS, Cron, historial de migraciones, recuentos, estado de la invitación, cola Push |
| Registros de Supabase Auth y del *edge* | Lectura | Secuencia de la invitación del 13-12-2026 entre 20:00 y 20:30 UTC |
| Pruebas locales | Ejecución | `npm test` (Node 22, Chromium local) y `python -m unittest laboratorio.test_evaluar` |

No se modificó código de la aplicación, Supabase, Vercel, variables, permisos, Cron ni datos. No se envió ningún correo. No se tocó el proyecto Supabase de la cafetería (`Ambarcakeapp`), que solo apareció en el listado de la organización.

### 2.2 Limitaciones

- **Configuración de Auth no legible directamente.** Las herramientas disponibles no exponen la *Site URL*, la lista de *Redirect URLs*, las plantillas ni el SMTP. Se infirieron de los registros: el enlace real enviado contenía `redirect_to=http://localhost:3000` y el remitente fue el servicio de correo por defecto de Supabase. La plantilla de recuperación **no** pudo observarse.
- **Sin dispositivo físico ni navegador autenticado.** No se inició sesión en Beta. No se midió rendimiento en teléfonos. Las afirmaciones de UX se basan en código, pruebas emuladas y documentación.
- **Sin pruebas contra Supabase real.** Las pruebas funcionales con datos ficticios se ejecutaron sobre los *fixtures* del repositorio (PGlite y respuestas simuladas).
- **Plan de Vercel y límites de cuota** no verificados en la cuenta. Las cifras de proveedores se tratan como supuestos que deben confirmarse.
- Los registros de Auth contienen correos y direcciones IP. No se reproducen aquí.

### 2.3 Clasificación de evidencia

| Código | Significado |
| --- | --- |
| A | Verificada en el despliegue real (datos, registros o comportamiento de Beta) |
| B | Verificada mediante integración controlada contra servicios reales |
| C | Verificada únicamente con pruebas unitarias, *fixtures* o *mocks* |
| D | Implementada, pero sin verificación encontrada |
| E | No implementada |

---

## 3. Estado real del repositorio y del despliegue

| Elemento | Documentación | Realidad comprobada |
| --- | --- | --- |
| SHA de Beta | `MATRIZ-FUNCIONAL.md` y `ONBOARDING-BETA.md` citan `55b7235` | `654a539` (PR #10 integrado a las 20:00 UTC y publicado) |
| Comunidad para invitados | «Preparada» en rama de piloto | Código en Beta; migración `20261213163000_nexo_fase8_beta_social.sql` **no aplicada**; `NEXO_FASE8_SOCIAL_INVITADOS` sin definir |
| Administración de invitaciones | «Implementada pero deshabilitada» | `NEXO_FASE8_INVITACIONES=1`, `NEXO_FASE8_BUZON_PRUEBA` definido, `NEXO_FASE8_ALTAS_INVITADOS` sin definir. Se creó y envió una invitación real a las 20:03 UTC |
| Historial de migraciones de Supabase | Migraciones versionadas en `supabase/` | `supabase_migrations` registra 20 versiones; faltan las de fase 5, fase 7, Bitácora, interacciones, Push base, consulta V1 y base Beta. Las versiones registradas no coinciden con los nombres de archivo |
| Tareas Cron | «12 tareas activas» / «13 tareas» | 14 definidas, 13 activas (`progol` histórica pausada) |

---

## 4. Auditoría crítica de autenticación e invitaciones (prioridad principal)

### 4.1 Flujo diseñado

1. El invitador crea un código en **Perfil → Configuración → Administrar invitaciones** (`nexo_fase8_invitados('crear')`).
2. El invitado abre `/#invita=CÓDIGO`, escribe su correo y pulsa «Verificar invitación» (`registro`).
3. El servidor comprueba que el alta pública de Auth está cerrada (`telegram/lib/invitados.js:22`, `publicSignupClosed`), reserva la invitación y llama a `admin.inviteUserByEmail(email, { redirectTo: "https://<alias Beta>/" })` (`telegram/lib/invitados.js:41`).
4. Supabase envía un correo. **El diseño exige** que la plantilla Invite apunte a `https://<alias Beta>/#auth=activar-invitado&codigo={{ .TokenHash }}` (`docs/ONBOARDING-BETA.md`, sección «Activación y reversión»).
5. La página lee el fragmento, lo borra (`telegram/app/beta-access.js:9`) y abre el diálogo para elegir contraseña (`beta-access.js:128`).
6. `nexo_activar_invitado` (`telegram/lib/beta-auth.js:121`) ejecuta `verifyOtp({ type: "invite", token_hash })`, valida la invitación, cambia la contraseña y crea la identidad Nexo.

### 4.2 Lo que ocurrió realmente (evidencia A)

Secuencia reconstruida de los registros de Auth y del *edge* (13-12-2026, UTC):

| Hora | Evento | Fuente |
| --- | --- | --- |
| 20:03:19 | El propietario inicia sesión (`grant_type=password`) y cierra la sesión local de Auth | `auth_logs` |
| 20:03:19 | Se crea la invitación (vence 14-12-2026 20:03 UTC) | `privado.nexo_beta_invitaciones` |
| 20:03:26 | `GET /settings` (comprobación del alta cerrada) y `POST /invite` con `service_role`; evento `user_invited`; `mail.send` de tipo `invite` desde el remitente por defecto de Supabase | `auth_logs` |
| 20:03:26 | La invitación queda reservada y `preparada` con el UUID de Auth | Base de datos |
| 20:14:28 | Desde la app de Gmail en Android: `GET /auth/v1/verify?token=…&type=invite&redirect_to=http://localhost:3000` → **303** | `edge_logs` |
| 20:14:28 | `user_signedup`, `login_method: implicit`; `email_confirmed_at` y `last_sign_in_at` quedan fijados; se crea una sesión de Auth que sigue abierta | `auth_logs`, `auth.users`, `auth.sessions` |
| — | No existe ningún `POST /verify`, `PUT /user` ni `logout` posterior | `auth_logs` |
| Estado actual | 0 filas en `privado.nexo_beta_invitados`; invitación sin `utilizada`; 0 sesiones de invitado | Base de datos |

### 4.3 Causa raíz confirmada

Tres errores de configuración simultáneos en Supabase Auth (ninguno está en el repositorio):

1. **Site URL = `http://localhost:3000`** (valor por defecto). Se ve en el parámetro `redirect_to` del enlace real y en el `referer` que GoTrue registra en todas sus peticiones.
2. **El alias Beta no figura en Redirect URLs.** El servidor pidió `redirectTo` al alias Beta. GoTrue lo sustituyó por la *Site URL*, que es lo que hace cuando el destino no está permitido.
3. **La plantilla Invite es la predeterminada.** Usa `{{ .ConfirmationURL }}` (enlace a `/auth/v1/verify`) en lugar del fragmento con `{{ .TokenHash }}` que espera Nexo. El propietario recibió el correo genérico «You've been invited / Accept invitation», que coincide con esa plantilla.

Consecuencia: al pulsar el enlace, Supabase **consumió el token de un solo uso**, confirmó el correo, emitió una sesión implícita y redirigió el teléfono a `localhost`, donde no hay nada. Aunque la redirección hubiera llegado a Beta, la aplicación tampoco habría funcionado: no procesa `#access_token`, `#error=` ni `?code=` (`telegram/app/beta-access.js:5-9`, `telegram/app/main.js:6395`).

### 4.4 Defectos de código que agravan el fallo (evidencia por inspección de código)

| Defecto | Ubicación | Efecto |
| --- | --- | --- |
| El token se consume antes de validar la invitación | `beta-auth.js:124-129` | Si falla `guestMayEnroll`, `comprobar_alta` o la política de contraseñas, el correo queda confirmado y el token gastado |
| Reinvitar a un correo ya existente responde 202 en silencio | `invitados.js:43` | `inviteUserByEmail` devuelve `email_exists`, no se ejecuta `preparar` y el administrador cree que se envió. **La cuenta invitada real está en ese estado**: cuando venza la invitación no habrá forma de reinvitarla sin intervención manual |
| `preparar` exige `invited_at` y que la invitación no esté ya preparada para otro UUID | migración `20261213074000…`, acción `preparar` | Un usuario que se dio de alta por otro camino nunca podrá ser invitado |
| Un único mensaje de error para causas distintas | `beta-auth.js:127` «La invitación caducó o fue revocada» | Diagnóstico imposible para el usuario y el soporte |
| El enlace de recuperación no indica `redirectTo` | `beta-auth.js:147` | Depende por completo de la *Site URL*, que es `localhost` |
| `vista = location.hash.slice(1)` acepta cualquier fragmento | `main.js:6395` | Un retorno `#access_token=…` se trataría como vista y el token quedaría en el historial |

### 4.5 Escenarios solicitados

| Escenario | Comportamiento actual | Evidencia |
| --- | --- | --- |
| El enlace no abre la pantalla correcta | Ocurre siempre con la configuración actual: lleva a `localhost` | A |
| El correo ya existe en Auth | 202 silencioso. No se envía correo y la invitación no se prepara. Callejón sin salida | Código |
| Cuenta creada pero no confirmada | `preparar` funciona si `invited_at` existe. Un registro previo por `signUp` impide el alta | Código |
| Invitación expirada | `reservar`, `comprobar_alta` y `activar` filtran `vence > now()`. El usuario ve «caducó o fue revocada». Sin autoservicio para pedir otra | Código + C |
| Abrir el enlace dos veces | Con la plantilla correcta, el segundo `verifyOtp` falla y muestra «caducó o fue revocada». Con la plantilla actual, el primer GET ya lo consumió | Código |
| Sesión anterior activa | `login` emite cookie nueva. El diálogo de activación no cierra la sesión del propietario si se prueba en el mismo navegador; la cookie se sobrescribe | Código |
| Reenvío de invitación | No existe. Hay que revocar y crear otra. Al mismo correo ya registrado en Auth no se puede volver a enviar (ver arriba) | Código |
| Invitación revocada | Correctamente rechazada en `reservar`, `preparar`, `comprobar_alta` y `activar` | Código + C |
| Pérdida de conexión durante la activación | Si se corta después de `verifyOtp`, el token ya se consumió y no hay reintento. El cliente muestra «Se interrumpió la conexión» | Código |
| El proveedor rechaza el correo | `inviteUserByEmail` con error 5xx devuelve 503 al invitado, pero la invitación queda reservada tres minutos. No hay rastreo de rebotes | Código + C |
| Enlace abierto fuera de la PWA instalada | Abre el navegador. La cookie `__Host-nexo` es por origen, así que la sesión creada en el navegador se comparte con la PWA en Android (Chrome). En iOS, Safari y la PWA no comparten almacenamiento | Razonamiento sobre plataforma, sin verificación física |

### 4.6 ¿Hace falta SMTP personalizado?

Son dos cuestiones distintas:

- **El fallo actual de activación no lo causa el SMTP.** El correo llegó; el enlace era incorrecto.
- **Para invitados externos sí se necesita SMTP propio.** El remitente registrado es el servicio por defecto de Supabase. Según la documentación de Supabase, ese servicio solo entrega a direcciones de miembros del equipo del proyecto y tiene un límite muy bajo por hora; no está pensado para usuarios reales. Que el correo de prueba llegara a una dirección del propietario es compatible con esa restricción si la dirección pertenece a la organización (no verificado).
- **Opciones gratuitas** (confirmar límites vigentes antes de decidir): un proveedor transaccional con plan gratuito y dominio verificado; o el SMTP de una cuenta de correo personal con contraseña de aplicación para un piloto de menos de diez personas. Un dominio propio mejora la entrega y es casi imprescindible para un producto público. `vercel.app` no puede verificarse como dominio remitente.

### 4.7 Recuperación de la cuenta invitada actual

La cuenta invitada está confirmada, sin contraseña conocida y con una invitación preparada que vence el **14-12-2026 a las 20:03 UTC**. Tras corregir la configuración de Auth (Site URL, Redirect URLs y plantillas de Invite y Recovery):

1. Usar «Recuperar contraseña» con ese correo. El enlace `#auth=restablecer&codigo=…` llama a `nexo_restablecer`.
2. Iniciar sesión. `login` (`beta-auth.js:83-92`) no encuentra identidad, comprueba `guestMayEnroll` (el buzón de prueba debe coincidir con ese correo) y ejecuta `activar`, que acepta la invitación preparada si aún no venció.

Si vence antes, hará falta una corrección de código (AUD-03) o una operación manual autorizada sobre `auth.users` y la invitación.

---

## 5. Auditoría de arquitectura

### 5.1 Estructura

| Capa | Archivos principales | Observación |
| --- | --- | --- |
| Frontend | `telegram/index.html` (1.435 líneas), `telegram/app/main.js` (7.411 líneas, 534 KB, 167 KB gzip, unas 612 funciones), 20 módulos auxiliares | `main.js` concentra navegación, vistas V1, Bitácora, Comunidad, Laboratorio, Melate, Progol, juegos, opiniones y administración. Los módulos nuevos están bien separados pero dependen de variables globales de `main.js` |
| Estilos | `global.css` (1.368), `liquid.css` (988), `nexo.css` (667), `experiencias.css`, `tokens.css` | 39 `!important`. Cuatro capas que se sobreescriben (histórico → Nexo → Liquid → experiencias) |
| API | `telegram/api/web.js` (658 líneas, 66 `case`), `telegram.js` (840, bot), `automatizacion.js`, `img.js`, `deportes.js`, `melate.js` | `web.js` es un *dispatcher* con ramas por identidad (histórica, invitado, V1 heredada) y por bandera |
| Lógica de servidor | `telegram/lib/*` (24 módulos) | Bien acotados. `runtime.js` contiene las guardas de rama, SHA, host y proyecto |
| Base de datos | `supabase/esquema.sql` (V1), `supabase/beta`, `fase5`, `fase7`, `fase8`, `migracion-v1` | Cada fase añade tablas de permisos y RPC propias. Las RPC públicas delegan en `privado.*` |
| Automatización | 10 *workflows* de GitHub, 9 scripts Python en la raíz, 14 tareas Cron | La mayoría sigue siendo V1 |

### 5.2 Identidad: tres modelos en paralelo

| Identidad | Tabla | Sesión | Quién la usa |
| --- | --- | --- | --- |
| Usuario V1 (Telegram/web heredada) | `public.usuarios` | Token de `web()` con `BOT_CLAVE` | Bot y web de producción |
| Cuenta histórica vinculada a Auth | `privado.nexo_v1_cuentas` (1 fila) | `privado.nexo_v1_sesiones` (33 filas, 7 vigentes) | Propietario en Beta |
| Invitado | `privado.nexo_beta_invitados` (0 filas) | `privado.nexo_beta_sesiones` | Futuros invitados |

`web.js:148-180` decide por cuál camino pasa cada petición. Los invitados tienen un subconjunto propio de operaciones (`lib/invitados.js`, `guestOperation`) y su propio perfil en JSON. El resultado: cada funcionalidad debe implementarse o autorizarse dos veces (propietario e invitado) y comprobarse con cada combinación de banderas.

**Recomendación:** evolucionar hacia una **identidad canónica = `auth.users.id`** con una tabla `perfiles` y una tabla de **roles** (`propietario`, `miembro`, `moderador`, `admin`, `suspendido`) de la que se derivan las capacidades. La vinculación con la Bitácora V1 se mantiene como **atributo** del perfil (`legacy_usuario`), no como identidad distinta. Ver `SEGURIDAD-Y-ARQUITECTURA.md`.

### 5.3 Banderas y restricciones de rama, dominio y SHA

- 30 variables `NEXO_*` leídas por el servidor; 15 banderas `=1` en el Preview de `nexo/beta`; al menos 5 banderas de invitados que todavía no existen en Vercel.
- `migrationPreviewAuthorized` (`lib/runtime.js:35`) exige a la vez entorno Preview, rama exacta, SHA de Git igual a `NEXO_V1_COMMIT`, host igual al alias, huella de respaldo, URL de Supabase y cuatro claves.

**Qué aporta seguridad real:** limitar el proyecto compartido a un único despliegue (host + rama) y no exponer claves en ramas antiguas. **Qué no aporta y sí cuesta:** fijar el SHA en una variable que hay que reescribir y redeplegar a mano en cada publicación (`scripts/publicar-nexo-beta.ps1`); la huella de respaldo usada como segundo secreto; una bandera por fase para funciones ya activas para el único usuario. Estas medidas generan los «problemas recurrentes de inicio de sesión al cambiar de rama»: la cookie `__Host-nexo` pertenece a cada host y cada alias antiguo queda deshabilitado por diseño.

### 5.4 Transición Bitácora V1 → Nexo

La transición se resolvió **añadiendo** capas en lugar de sustituirlas: cada fase dejó su tabla de permisos, su RPC pública, su RPC privada, su script de desactivación y su bandera. Es una estrategia prudente para no romper datos históricos y está bien ejecutada, pero ha convertido la arquitectura en una matriz de compatibilidad. Las capacidades `nexo_fase5_permisos`, `nexo_fase8_bitacora_permisos` y `nexo_fase8_interaccion_permisos` deberían unificarse antes de admitir usuarios.

---

## 6. Auditoría de permisos

La matriz completa de capacidades por identidad está en [MATRIZ-FUNCIONAL-VERIFICADA.md §3](MATRIZ-FUNCIONAL-VERIFICADA.md#3-matriz-de-capacidades-por-identidad).

Conclusiones:

- **Aislamiento del histórico del propietario (verificado por código y pruebas C):** un token de invitado nunca se resuelve en `nexo_v1_identidad('resolver')`; la rama de invitados (`web.js:148-180`) termina en `guestOperation` o en operaciones sociales y de Bitácora propias, y no llega al `switch` de RPC históricas. `img.js` solo sirve imágenes históricas a sesiones que resuelven en `nexo_v1_cuentas` (1 fila).
- **Incorporación sin intervención manual: no es posible.** Un invitado obtiene perfil, tema, favorito y experiencia. Para Comunidad necesita `NEXO_FASE8_SOCIAL_INVITADOS` y la migración social; para la Bitácora, una fila en `nexo_beta_bitacora_permisos`, capacidades en `nexo_fase8_bitacora_permisos` y `NEXO_FASE8_BITACORA_INVITADOS`.
- **Coherencia frontend/API/BD:** las capacidades se comprueban en la RPC (BD) y la API filtra operaciones. El frontend oculta según `nexo_config` y capacidades. No se encontró un control que exista solo en la interfaz para operaciones nuevas.
- **Redundancia:** la misma capacidad conceptual («archivar») existe en tres tablas. `social_moderar` y el permiso de invitador son las únicas capacidades que deberían seguir siendo individuales.
- **Moderador y administrador** no son roles: son filas sueltas (`social_moderar` en `nexo_fase5_permisos`, `activo` en `nexo_beta_invitadores`).

---

## 7. Auditoría de seguridad

Detalle y clasificación en [SEGURIDAD-Y-ARQUITECTURA.md](SEGURIDAD-Y-ARQUITECTURA.md). Resumen:

| Área | Estado | Evidencia |
| --- | --- | --- |
| RLS | Activa en 63 tablas, sin políticas. Bloquea `anon` y `authenticated` | Advisor de Supabase (A) |
| RPC nuevas | `SECURITY DEFINER`, `search_path=''`, solo `service_role` | SQL sobre `pg_proc` (A) |
| RPC heredadas | 17 `SECURITY DEFINER` ejecutables por `anon` (5 también por `authenticated`), protegidas por `p_clave` comparada con `privado.secretos` | Advisor + código fuente (A) |
| Secretos en BD | `privado.secretos` guarda en texto plano la clave del bot, un token de GitHub y la clave privada VAPID | SQL (A). Valores no consultados |
| GRANT | `anon` y `authenticated` tienen todos los privilegios (incluido `TRUNCATE`) en 27 tablas públicas; la protección depende solo de RLS | SQL (A) |
| CSRF | `sameOriginJSON` + `SameSite=Strict` | Código + C |
| XSS | 217 inserciones de HTML en `main.js`, 510 usos del escape `h()`. Sin CSP | Código. No se confirmó vulnerabilidad |
| Inyección SQL | RPC parametrizadas, sin SQL dinámico observado en las nuevas | Código |
| Subida de imágenes | `normalizeProfileImage` reprocesa con `sharp`, limita dimensiones y elimina metadatos | Código + C |
| Sesiones | Hash SHA-256 en BD, 7 días, revocación en cambio de contraseña y suspensión. Sin limpieza de caducadas | Código + A (recuentos) |
| Limitación de frecuencia | Solo en invitaciones, historias, publicaciones, Push y sociales. Nada en `login`, `nexo_recuperar` ni `registro` | Código |
| Service Worker | No guarda `/api`. Shell con caché primero | Código |
| Secretos en repositorio e historial | Ningún patrón de clave encontrado | `git grep` y `git log -p` |
| Dependencias npm | `npm audit`: 0 vulnerabilidades | Ejecución |
| Auth | Protección contra contraseñas filtradas desactivada | Advisor (A) |

No se encontraron vulnerabilidades explotables confirmadas en el código nuevo de Nexo. El riesgo principal de seguridad es **heredado**: la clave compartida del bot.

---

## 8. Auditoría de base de datos

- **Tamaño:** 28 MB. Mayores tablas: `public.archivo` (6 MB, unas 11.500 filas), `cron.job_run_details` (1,8 MB), `pronosticos`, `senales`.
- **Separación histórico/nuevo:** correcta en esquemas (`public` V1, `privado` Nexo). Las RPC nuevas no modifican tablas V1, salvo el escritor de Progol, que usa la misma tabla.
- **Integridad referencial:** las tablas de invitados referencian `auth.users(id)` sin `ON DELETE`. Borrar un usuario de Auth fallará o dejará referencias. No hay estrategia de eliminación de cuentas (PR #11 la empieza).
- **Imágenes:** se guardan en Postgres en base64 (`data:` URL de hasta unos 600 KB) y no hay *buckets* de Storage (0). Con fotos de publicaciones, historias y avatares, la base crecería mucho más rápido que con Storage.
- **Historial de migraciones incompleto:** solo 7 migraciones Nexo figuran en `supabase_migrations` y con versiones distintas a los nombres de archivo. No es posible reconstruir el esquema real con `supabase db reset` a partir del repositorio con garantías.
- **Respaldo:** `respaldo-mes` (GitHub Actions + bot). Docs describen restauraciones en PGlite. No hay prueba de restauración automatizada ni PITR (no disponible en el plan gratuito según la documentación de Supabase).
- **Proyecto compartido:** V1, bot, Cron, secretos y Nexo conviven. La misma organización contiene otros proyectos (incluido el de la cafetería). Un error de permisos de organización o una pausa por inactividad afecta a todo.

---

## 9. Auditoría funcional

Ver la [matriz funcional verificada](MATRIZ-FUNCIONAL-VERIFICADA.md). Hallazgos más relevantes:

- **Funciones nuevas sin uso real:** `privado.nexo_fase5_publicaciones` 0, `nexo_fase5_comentarios` 0, `nexo_fase8_historias` 0, `nexo_fase8_bitacora` 0, `social_perfiles` 0. El propietario aún no tiene alias social, requisito para historias y reacciones.
- **Fotos de publicaciones permanentes:** `docs/MATRIZ-FUNCIONAL.md` las da por «Operativa», pero la tabla no tiene columna de foto y la acción `foto` no existe en la BD. Desde `654a539`, `/api/img?post=` responde 404 siempre que `NEXO_FASE8_SOCIAL_INVITADOS` no esté activa (`telegram/api/img.js:32`), incluso para el propietario.
- **Botones que terminan en 409:** Quiniela, Retos, Práctica y Opiniones siguen enrutables (`telegram/app/navigation.js`) y sus operaciones devuelven «Esta acción se habilitará después de la transición».
- **Pantallas huérfanas:** `lol` y `juegos` existen en `index.html` pero el enrutador las redirige a Inicio.
- **Push:** la cola tiene 5 filas, todas de tipo `prueba` (2 entregadas con HTTP 201). Ningún aviso de resultados, noticias o cambio de contraseña se ha producido en real.

---

## 10. Experiencia de usuario (sin rediseño)

Evaluado sobre código y pruebas emuladas, sin dispositivo físico.

- **Navegación:** cinco grupos claros, pero los alias de ruta (`deportes→hoy`, `bitacora→resultados`, `mis-apuestas→normal`) muestran nombres internos distintos de los visibles. Conviene alinear los identificadores con los nombres.
- **Errores:** varios mensajes son correctos y no revelan existencia de cuentas. Los de activación agrupan causas distintas.
- **Estados vacíos:** con 0 filas reales en Comunidad, la primera impresión de un invitado será un feed vacío. Hace falta un estado vacío explícito con la primera acción sugerida.
- **Funciones que fallan al usarse:** las rutas con 409 dan sensación de producto roto. Deben salir de la navegación Beta sin borrar datos.
- **Accesibilidad:** existe `tests/visual/accesibilidad.mjs`, pero no forma parte de CI. No se ejecutó en esta auditoría.
- **Conflictos de estilos históricos con Liquid:** cuatro hojas apiladas y 39 `!important`. Las pruebas `experiencias se aplican al instante…` y `Liquid v1 conserva interruptores` pasan en Chromium. Sin verificación visual en dispositivo.

---

## 11. Notificaciones

- **Renovación de suscripción:** `sw.js` no maneja `pushsubscriptionchange`. Si el navegador renueva la suscripción, el servidor solo lo descubre cuando el proveedor responde 404/410 y marca el dispositivo como expirado. El usuario debe volver a activar Push. Esto **no evita** que se repita el fallo inicial; solo lo diagnostica mejor.
- **Cola:** una fila de prueba del 13-12-2026 05:54 UTC sigue `terminado=false` con 0 intentos, pese a que el trabajador corre cada minuto. Probablemente su dispositivo fue sustituido y la fila quedó huérfana (hipótesis).
- **Contenido:** el texto es genérico («Tienes un aviso nuevo») y abre un identificador opaco (`lib/push-nexo.js:95-104`). Correcto para privacidad.
- **Resumen heredado:** `resumen-push` sigue llamando a `/api/telegram?resumen_push=1` en producción con la clave del bot y puede incluir importes.
- **Respuesta del servidor frente a recepción:** HTTP 201 del proveedor solo indica aceptación. La única recepción física confirmada es la del Galaxy S25+ del propietario, según la documentación.

---

## 12. Telegram y automatizaciones

Inventario completo en [SEGURIDAD-Y-ARQUITECTURA.md §6](SEGURIDAD-Y-ARQUITECTURA.md#6-inventario-de-automatizaciones). Si el bot se apagara:

- Dejarían de ejecutarse resultados, pronósticos, calibraciones, alertas, resumen semanal, Excel Gurú y respaldo mensual, porque sus *workflows* usan el token del bot o sus rutas.
- `melate-registro` y `resumen-push` dejarían de funcionar si se retirara el **despliegue de producción** `bot-apuestas-telegram.vercel.app`, aunque no dependen de Telegram como mensajería.
- Seguirían funcionando: Web Push de Nexo (`nexo-fase8-push`) y Progol independiente (`nexo-progol-operativo`).

Error recurrente en producción del bot: `null value in column "usuario" of relation "mascota"` (586 eventos entre el 5-11 y el 13-12-2026, `lib/mas.js:233`).

---

## 13. Rendimiento

- Carga inicial: `main.js` 167 KB gzip en un único módulo; cinco hojas CSS; precarga de 4 fuentes en el Service Worker. Es asumible en 4G, pero todo el código V1 (juegos, LoL, tienda) viaja en cada carga.
- `nexo_config` se pide en cada arranque y, para el propietario, consulta la BD.
- Consultas: paginación por cursor en Comunidad y Bitácora personal. El archivo deportivo es la tabla mayor.
- `tests/visual/rendimiento.mjs` existe pero no está en CI y no se ejecutó. **No hay mediciones en teléfonos físicos.**

---

## 14. Infraestructura y viabilidad

Supuestos explícitos: plan gratuito de Supabase y plan Hobby de Vercel (no verificado en la cuenta); uso medio de 10 sesiones al día por usuario; fotos de hasta 600 KB en Postgres.

| Usuarios | Primer cuello de botella previsible |
| --- | --- |
| 5 | **Correo**: el SMTP por defecto de Supabase no entrega a externos. Sin SMTP propio no hay altas |
| 25 | **Permisos manuales y soporte**: cada alta exige SQL y banderas. Correo transaccional con límite diario del proveedor gratuito |
| 100 | **Tamaño de BD** si se activan fotos en Postgres (límite de 500 MB del plan gratuito, según Supabase). Ejecuciones de funciones y la tarea Push cada minuto |
| 500 | Conexiones y CPU de Supabase gratuito, límites de Auth por IP del servidor, pausa por inactividad del plan gratuito, ausencia de PITR |
| 1.000 | Términos de uso: Vercel Hobby está limitado a uso no comercial (verificar); Supabase gratuito sin SLA ni copias automáticas suficientes para un producto público |

Beta privada (≤10 personas) es viable en infraestructura gratuita **si** se configura SMTP propio. Un lanzamiento público exige dominio propio, plan de pago o equivalente en BD y alojamiento, Storage para imágenes, observabilidad con alertas y copias con restauración probada.

---

## 15. Calidad de las pruebas

Ejecución en esta auditoría (Node 22.23.5, Chromium local, Playwright 1.66.0):

```text
npm test                       → tests 50, pass 50, fail 0, duration 54,1 s
python -m unittest laboratorio  → Ran 2 tests, OK
npm audit                      → 0 vulnerabilities
```

En la primera ejecución fallaron 16 pruebas de navegador porque el entorno local tenía otra versión de Chromium. Se resolvió apuntando al navegador instalado sin modificar el repositorio. No es un defecto del producto.

Observaciones:

- **Auth totalmente simulada:** `tests/beta-auth.test.js` y `tests/beta-private-auth.test.js` sustituyen `globalThis.fetch` y devuelven respuestas de GoTrue fabricadas. `/auth/v1/verify` se simula como `POST` con `token_hash` (el diseño esperado), no como el `GET` que Supabase usa con la plantilla predeterminada. **Estas pruebas pasarían con cualquier configuración de Auth.**
- **BD en PGlite:** `tests/migracion-v1-db.test.js:45-46` crea un `auth.users` mínimo. No hay GoTrue, `pg_net` ni `pg_cron` reales.
- **Navegador con backend falso:** `tests/nexo.test.js` contiene 83 rutas interceptadas (`page.route`/`fulfill`).
- **Fuera de CI:** accesibilidad, capturas y rendimiento (`tests/visual/*.mjs`).
- **Sin pruebas de configuración:** nada comprueba *Site URL*, *Redirect URLs*, plantillas, SMTP, banderas de Vercel ni que el SHA autorizado coincide.

La cantidad de pruebas no es indicador de que el producto funcione. Las pruebas actuales verifican contratos internos (valiosos), no el sistema desplegado.

---

## 16. Evaluación crítica de decisiones

| Pregunta | Respuesta |
| --- | --- |
| ¿Arquitectura demasiado compleja? | Sí, en identidad, permisos y banderas. No en el núcleo de RPC y RLS, que es sólido |
| ¿Deuda técnica acumulada? | Sí: monolito `main.js`, cuatro capas CSS, historial de migraciones incompleto, documentación obsoleta, dependencias V1 |
| ¿Demasiadas banderas y permisos? | Sí: 15 banderas activas para un solo usuario y 29 filas de capacidades para una persona |
| ¿Duplicación por fases? | Sí: tablas de permisos por fase, guardas por fase en `runtime.js`, rutas duplicadas para propietario e invitado |
| Decisiones acertadas | RPC solo `service_role`; `search_path=''`; cookie `__Host-` estricta; reprocesar imágenes; separar escritura nueva en `privado`; Progol independiente con reversión probada; texto genérico en Push |
| Decisiones a reconsiderar | SHA fijado por variable; identidad de invitado paralela; una bandera por fase; publicar Beta como Preview; imágenes en Postgres; probar Auth solo con *mocks*; declarar «Operativa» sin uso real |
| Qué simplificar | Identidad canónica, roles, una sola tabla de capacidades, banderas por producto (no por fase), Beta en dominio de producción propio |
| Retirar de la navegación (sin borrar datos) | Quiniela, Retos, Práctica, Opiniones, LoL, juegos/tienda/mascota, Comparador en modos heredados que devuelvan 409 |
| Riesgos al incorporar usuarios | Alta imposible; permisos manuales; datos personales sin exportación ni borrado completo; correo no entregado; soporte sin diagnóstico |
| Bloqueantes reales | AUD-01, AUD-03, AUD-04, AUD-05, AUD-06 |
| Qué puede esperar | Monolito, CSS, rendimiento, Storage, retirada de Telegram |
| ¿Es viable seguir con la arquitectura actual? | Sí, con refactorización parcial de identidad y permisos antes de abrir el piloto |
| Coste de mantenerla | Alto: cada función nueva exige migración + tabla de permisos + bandera + guardas + documentación + doble ruta propietario/invitado |
| ¿Refactorizar antes del lanzamiento? | Sí: identidad/permisos y `beta-auth`. No es necesario reescribir el frontend antes del piloto |

---

## 17. Hallazgos priorizados

Formato completo de cada hallazgo en [PLAN-DE-CORRECCIONES.md](PLAN-DE-CORRECCIONES.md). Lista:

| ID | Prioridad | Título | Estado | Evidencia |
| --- | --- | --- | --- | --- |
| AUD-01 | P0 | La activación de invitaciones es imposible por la configuración de Supabase Auth | Confirmado | A |
| AUD-02 | P1 | Recuperación de contraseña y confirmación de correo dependen de la misma configuración | Hipótesis de alta confianza | Código + A parcial |
| AUD-03 | P1 | La activación no es recuperable: token consumido antes de validar y reinvitación silenciosa imposible | Confirmado | Código + A |
| AUD-04 | P1 | El frontend ignora los retornos estándar de Supabase Auth | Confirmado | Código |
| AUD-05 | P1 | Se usa el SMTP por defecto de Supabase, no apto para invitados externos | Confirmado (remitente) | A + documentación del proveedor |
| AUD-06 | P1 | Incorporar un usuario exige permisos manuales en tres tablas y banderas adicionales | Confirmado | A |
| AUD-07 | P1 | Las pruebas de Auth y de extremo a extremo son completamente simuladas | Confirmado | Código |
| AUD-08 | P1 | Funciones heredadas `SECURITY DEFINER` abiertas a `anon` con una clave maestra compartida en texto plano | Confirmado | A |
| AUD-09 | P2 | Tres modelos de identidad y tres almacenes de sesión | Confirmado | Código + A |
| AUD-10 | P2 | Proliferación de banderas y vinculación manual de SHA y host | Confirmado | A |
| AUD-11 | P2 | Regresión: fotos de publicaciones 404 y código por delante del esquema | Confirmado | Código + A |
| AUD-12 | P2 | Documentación obsoleta y afirmaciones sin respaldo | Confirmado | Código + A |
| AUD-13 | P2 | Historial de migraciones incompleto e inconsistente | Confirmado | A |
| AUD-14 | P2 | Funciones «operativas» sin ningún uso real | Confirmado | A |
| AUD-15 | P2 | Sin limitación de frecuencia propia en acceso y recuperación | Confirmado (código); efecto por IP: hipótesis | Código |
| AUD-16 | P2 | Sin Content-Security-Policy ni protección contra *framing* | Confirmado | Código |
| AUD-17 | P2 | Frontend monolítico | Confirmado | Código |
| AUD-18 | P2 | Rutas navegables con operaciones deshabilitadas | Confirmado | Código + documentación |
| AUD-19 | P2 | Imágenes en Postgres en base64, sin Storage | Confirmado | Código + A |
| AUD-20 | P2 | Dependencia operativa de Telegram, GitHub Actions y del despliegue de producción | Confirmado | A |
| AUD-21 | P2 | Observabilidad insuficiente de Cron y entregas | Confirmado | A |
| AUD-22 | P2 | Privilegios amplios en tablas públicas que dependen solo de RLS | Confirmado | A |
| AUD-23 | P2 | Push sin renovación automática y con filas huérfanas | Confirmado / causa: hipótesis | Código + A |
| AUD-24 | P2 | Proyecto Supabase compartido con radio de impacto amplio | Confirmado | A |
| AUD-25 | P2 | Mensajes de error de activación ambiguos | Confirmado | Código |
| AUD-26 | P2 | El PR #11 sigue ampliando funciones durante el bloqueo | Confirmado | GitHub |
| AUD-27 | P2 | Beta servida como Preview con publicación manual | Confirmado | A |
| AUD-28 | P3 | Error recurrente en el bot de producción (`mascota.usuario`) | Confirmado | A |
| AUD-29 | P3 | Protección de contraseñas filtradas desactivada y `pg_net` en `public` | Confirmado | A |
| AUD-30 | P3 | Sesiones caducadas sin limpieza | Confirmado | A |
| AUD-31 | P3 | Versionado manual del Service Worker y caché «compartido» sin purga | Confirmado | Código |
| AUD-32 | P3 | Pruebas visuales fuera de CI y dependencia de versión de navegador | Confirmado | Código + ejecución |
| AUD-33 | P3 | Pantallas huérfanas y código V1 en el paquete principal | Confirmado | Código |

---

## 18. Puntuaciones

### Metodología

Cada área se puntuó con una escala anclada:

- **0–20:** inexistente o roto en su función esencial.
- **21–40:** existe, pero falla en flujos esenciales o carece de evidencia real.
- **41–60:** funciona parcialmente; deuda o riesgos significativos.
- **61–80:** funcional con riesgos acotados y evidencia B o A.
- **81–100:** sólido, verificado en real y mantenible.

Se partió del estado observado y se ajustó por la calidad de la evidencia: una función con solo evidencia C no puede superar 60. El número de archivos, líneas o pruebas no se usó como indicador.

| Área | Puntuación | Justificación | Evidencia suficiente |
| --- | --- | --- | --- |
| Arquitectura | 45 | Núcleo RPC/RLS sólido; identidad, permisos y banderas sobrecomplicados | Sí |
| Mantenibilidad | 35 | `main.js` monolítico, cuatro capas CSS, migraciones sin historial fiable, doble ruta propietario/invitado | Sí |
| Seguridad | 55 | Controles nuevos correctos; clave maestra heredada abierta a `anon`, secretos en tabla, sin CSP ni límites de acceso | Sí |
| Autenticación | 25 | Entrada del propietario funciona (A); alta de invitados rota (A); recuperación no verificada | Sí |
| Base de datos | 50 | RLS y separación correctas; migraciones incompletas, imágenes en base64, sin estrategia de borrado | Sí |
| Calidad del frontend | 40 | Módulos nuevos limpios; monolito y estilos apilados | Parcial |
| Experiencia de usuario | 50 | Navegación clara; rutas rotas, estados vacíos, errores ambiguos | **Insuficiente** (sin dispositivo) |
| Funcionalidad | 45 | Consulta deportiva y Bitácora histórica funcionan; funciones nuevas sin uso real | Parcial |
| Notificaciones | 55 | Canal independiente con recepción física confirmada; sin renovación, sin eventos reales | Parcial |
| Independencia de Telegram | 30 | Solo Push y Progol independientes de 14 tareas | Sí |
| Calidad de pruebas | 35 | Contratos internos bien cubiertos; nada contra servicios reales; scripts visuales fuera de CI | Sí |
| Rendimiento | 50 | Tamaño razonable; sin mediciones físicas | **Insuficiente** |
| Escalabilidad | 35 | Altas manuales, imágenes en BD, plan gratuito | Parcial |
| Documentación | 40 | Abundante y detallada, pero desactualizada y con afirmaciones no respaldadas | Sí |
| Preparación beta privada | 30 | Bloqueada por AUD-01, AUD-03, AUD-04, AUD-05 y AUD-06 | Sí |
| Preparación lanzamiento público | 10 | Requiere además dominio, SMTP, roles, borrado, observabilidad y planes de pago | Sí |
