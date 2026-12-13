# Handoff para ChatGPT y Codex — Auditoría independiente de Nexo

Documento autocontenido. No requiere leer la conversación que lo originó. Detalle completo en [AUDITORIA-INTEGRAL.md](AUDITORIA-INTEGRAL.md), [MATRIZ-FUNCIONAL-VERIFICADA.md](MATRIZ-FUNCIONAL-VERIFICADA.md), [SEGURIDAD-Y-ARQUITECTURA.md](SEGURIDAD-Y-ARQUITECTURA.md) y [PLAN-DE-CORRECCIONES.md](PLAN-DE-CORRECCIONES.md).

## 1. Resumen ejecutivo

Nexo (evolución de Bitácora V1) tiene un núcleo de servidor bien protegido (RPC solo `service_role`, RLS en todas las tablas, cookie `__Host-` estricta, control de origen) y 50/50 pruebas en verde. Sin embargo, **no puede incorporar a ninguna persona nueva**: la activación de invitaciones está rota por la configuración de Supabase Auth, y la causa está confirmada con registros. Las pruebas no lo detectaron porque simulan Supabase Auth por completo.

Además: las funciones nuevas declaradas «Operativas» no tienen ningún uso real (0 filas); el modelo de permisos exige SQL manual por usuario; hay 30 variables `NEXO_*` y tres modelos de identidad; 11 de 14 tareas Cron siguen dependiendo de Telegram, GitHub Actions o del despliegue de producción del bot; y la documentación describe un SHA anterior.

**Recomendación:** no reconstruir. Congelar funcionalidades, corregir Auth, completar un alta real de extremo a extremo y refactorizar parcialmente identidad y permisos antes de abrir el piloto.

## 2. SHA exacto auditado

`654a539d953de8d7d385aa316a8c7a1caa4c3997` (`nexo/beta`, PR #10 integrado el 13-12-2026 a las 20:00 UTC).

## 3. SHA publicado en Beta

`654a539d953de8d7d385aa316a8c7a1caa4c3997`. Despliegue `dpl_ANvefDXUqBhxbpJSMWAFJzhZdPFa`, `READY`, alias `https://bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app`. `NEXO_V1_COMMIT` coincide.

## 4. PR pendientes

- **#11** `nexo/fase8e-cuenta → nexo/beta`, borrador: portabilidad de invitados, solicitudes de baja, Excel privado de respaldo. Añade la bandera `NEXO_FASE8_DATOS_INVITADOS` y una migración. **No corrige las invitaciones. Mantener congelado.**
- **#1** `mejoras-v2-juegos-personalizacion → main`, borrador histórico de V2. Fuera de alcance.

## 5. Alcance y limitaciones

- Inspeccionado: repositorio completo, Vercel (despliegues, nombres de variables, errores de 7 días), Supabase `bot-apuestas` (solo `SELECT` agregados, *advisors*, Cron, migraciones, registros de Auth y *edge*).
- No se modificó nada ni se enviaron correos. No se accedió al proyecto de la cafetería.
- No se pudo leer directamente la configuración de Auth (*Site URL*, plantillas, SMTP). Se dedujo de los registros.
- Sin dispositivo físico ni sesión autenticada en Beta.
- Pruebas ejecutadas localmente: `npm test` 50/50 (tras apuntar Playwright al Chromium local), Laboratorio 2/2, `npm audit` 0.

## 6. Causa del problema de invitaciones (confirmada)

Registros del 13-12-2026 (UTC):

1. 20:03:26: `POST /auth/v1/invite` (service_role) y `mail.send` tipo `invite` desde el SMTP por defecto de Supabase.
2. 20:14:28: desde la app de Gmail en Android, `GET /auth/v1/verify?token=…&type=invite&redirect_to=http://localhost:3000` → 303; `user_signedup` con `login_method: implicit`.
3. Nunca se llamó a `nexo_activar_invitado`. La invitación sigue preparada y sin usar; 0 invitados activados.

Causa: (a) **Site URL = `http://localhost:3000`**; (b) **el alias Beta no está en Redirect URLs**, así que GoTrue ignoró el `redirectTo` de `telegram/lib/invitados.js:41`; (c) **plantilla Invite predeterminada** (`{{ .ConfirmationURL }}`) en vez de `{{ .SiteURL }}/#auth=activar-invitado&codigo={{ .TokenHash }}`. Supabase consumió el token por GET y mandó el teléfono a `localhost`.

Agravantes en código: el frontend no procesa `#access_token`, `#error=` ni `?code=` (`telegram/app/beta-access.js:5-9`); el token se consume antes de validar (`telegram/lib/beta-auth.js:124`); reinvitar un correo ya existente responde 202 sin enviar nada (`telegram/lib/invitados.js:43`).

La cuenta invitada de prueba puede rescatarse **antes del 14-12-2026 20:03 UTC**: corregir la configuración, usar «Recuperar contraseña» con ese correo e iniciar sesión (el `login` activa la invitación preparada si el correo coincide con `NEXO_FASE8_BUZON_PRUEBA`).

**SMTP:** el fallo actual no es del SMTP, pero el SMTP por defecto de Supabase no sirve para invitados externos. Hace falta uno propio (hay opciones gratuitas; confirmar límites).

## 7. Los diez hallazgos más importantes

| # | ID | Prio. | Hallazgo |
| --- | --- | --- | --- |
| 1 | AUD-01 | P0 | Activación de invitaciones imposible: *Site URL* `localhost`, Redirect URLs sin el alias, plantilla Invite por defecto |
| 2 | AUD-03 | P1 | Activación no recuperable: token gastado antes de validar; reinvitación silenciosa imposible |
| 3 | AUD-07 | P1 | Pruebas de Auth y E2E 100 % simuladas: pasan con Auth rota |
| 4 | AUD-06 | P1 | Altas requieren SQL manual: 29 capacidades en 3 tablas, todas de una sola cuenta |
| 5 | AUD-05 | P1 | SMTP por defecto de Supabase, no apto para externos |
| 6 | AUD-04 | P1 | Frontend ignora retornos estándar de Auth |
| 7 | AUD-02 | P1 | Recuperación de contraseña probablemente rota por la misma configuración |
| 8 | AUD-08 | P1 | 17 RPC heredadas `SECURITY DEFINER` abiertas a `anon` con una clave maestra compartida guardada en texto plano |
| 9 | AUD-14 | P2 | Funciones «operativas» con 0 filas reales (publicaciones, comentarios, historias, Bitácora personal, perfiles sociales) |
| 10 | AUD-11 | P2 | Regresión en `654a539`: `/api/img?post=` 404 para todos sin la bandera de invitados; el código llama a una acción `foto` inexistente en la BD |

## 8. Bloqueantes reales de la beta

AUD-01, AUD-02, AUD-03, AUD-04, AUD-05, AUD-06. Sin ellos, ninguna persona externa entra ni puede usar Comunidad o Bitácora sin SQL manual.

## 9. Vulnerabilidades confirmadas

No se confirmó ninguna vulnerabilidad explotable en el código nuevo de Nexo. Debilidades confirmadas de configuración (no explotadas):

- AUD-08: 17 funciones `SECURITY DEFINER` ejecutables por `anon`, protegidas solo por una clave compartida comparada con `=`; la clave, un token de GitHub y la clave privada VAPID están en texto plano en `privado.secretos`.
- AUD-22: `GRANT` completo (incluido `TRUNCATE`) a `anon` y `authenticated` en 27 tablas públicas; la única barrera es RLS.
- AUD-29: protección de contraseñas filtradas desactivada.

## 10. Riesgos pendientes de verificar

- Contenido de la plantilla Recovery y entrega real de la recuperación (AUD-02).
- Si los límites por IP de Supabase Auth afectan al servidor de Vercel (AUD-15).
- Causa de la fila Push huérfana (AUD-23).
- Variables de las ramas de fases antiguas en Vercel: solo se revisaron `nexo/beta` y `nexo/fase7-integracion-liquid`.
- Plan real de Vercel y sus condiciones de uso comercial.
- Recepción Push en iOS y escritorio; rendimiento en teléfonos físicos.
- Ausencia de XSS en las 217 inserciones de HTML de `main.js` (no se encontró, no se probó exhaustivamente).

## 11. Decisiones arquitectónicas cuestionables

- Fijar el SHA autorizado en una variable y publicar con script manual (`NEXO_V1_COMMIT`, `scripts/publicar-nexo-beta.ps1`).
- Servir Beta como Vercel Preview.
- Identidad de invitado paralela a la histórica (`nexo_beta_invitados` frente a `nexo_v1_cuentas`).
- Una bandera y una tabla de permisos por fase.
- Imágenes en Postgres en base64.
- Validar Auth solo con *mocks*.
- Declarar «Operativa» tras transacciones revertidas.

## 12. Propuesta de simplificación

1. **Identidad canónica:** `auth.users.id` + `privado.perfiles` (con `legacy_usuario` opcional para la Bitácora V1 del propietario).
2. **Roles:** `miembro`, `moderador`, `admin`, `propietario`, `suspendido`; capacidades derivadas del rol en un catálogo único; excepciones explícitas.
3. **Un único almacén de sesiones.**
4. **Banderas por producto** (`NEXO_ALTAS`, `NEXO_COMUNIDAD`, `NEXO_PUSH`) con fecha de retirada.
5. **Proyecto Vercel propio** con dominio de producción y sin fijación de SHA.
6. **Storage** para imágenes.

Migrar con vistas de compatibilidad y sin borrar datos.

## 13. Dependencias restantes de Telegram

Dependen del bot o de su despliegue: `alertas-manana`, `alertas-tarde`, `guru-manana`, `guru-tarde`, `guru-excel`, `resultados-15min`, `resultados-madrugada`, `resumen-lunes`, `respaldo-mes` (todas vía GitHub Actions y el token del bot); `melate-registro` y `resumen-push` (vía `bot-apuestas-telegram.vercel.app`). Independientes: `nexo-fase8-push`, `nexo-progol-operativo`. `progol` histórica está pausada.

## 14. Estado de las funciones principales

| Función | Estado | Evidencia |
| --- | --- | --- |
| Entrada del propietario | Funciona | A |
| Alta de invitados | Rota | A |
| Recuperación de contraseña | No verificada, probablemente rota | C |
| Deportes y marcadores | Funciona (pública) | C + uso |
| Bitácora V1 (lectura) | Funciona para el propietario | A |
| Bitácora personal nueva | Solo propietario, 0 usos | C |
| Comunidad nueva | Solo propietario, 0 perfiles y 0 publicaciones | C |
| Comunidad para invitados | Deshabilitada (migración no aplicada) | C |
| Laboratorio, Melate, Progol | Lectura funciona; Progol independiente con primer ciclo real | A |
| Web Push Nexo | Funciona para el propietario (recepción física documentada); solo pruebas | A |
| Exportación y borrado de cuenta | No existe (PR #11 en borrador) | E |

## 15. Estado de las pruebas

- `npm test`: 50 pruebas, 50 aprobadas (54 s). Laboratorio: 2/2.
- Todas las pruebas de Auth sustituyen `fetch`; la BD es PGlite con un `auth.users` mínimo; las pruebas de navegador usan 83 rutas interceptadas.
- Ninguna prueba cubre configuración de Auth, plantillas, SMTP, variables de Vercel ni Cron real.
- `tests/visual/*.mjs` (accesibilidad, capturas, rendimiento) no se ejecutan en CI.

## 16. Puntuaciones justificadas

Escala anclada: 0–20 roto; 21–40 falla en lo esencial o sin evidencia real; 41–60 parcial con deuda; 61–80 funcional con riesgos acotados y evidencia A/B; 81–100 sólido y verificado. Una función con solo evidencia C no supera 60.

| Área | Nota | Motivo principal |
| --- | --- | --- |
| Arquitectura | 45 | Núcleo sólido; identidad y permisos sobrecomplicados |
| Mantenibilidad | 35 | Monolito, CSS apilado, migraciones sin historial |
| Seguridad | 55 | Controles nuevos correctos; clave maestra heredada |
| Autenticación | 25 | Alta rota en real; recuperación sin verificar |
| Base de datos | 50 | RLS correcta; migraciones incompletas; imágenes en BD |
| Calidad del frontend | 40 | Módulos nuevos limpios; `main.js` de 534 KB |
| Experiencia de usuario | 50 | Rutas que fallan, estados vacíos; *evidencia insuficiente* |
| Funcionalidad | 45 | Funciones nuevas sin uso real |
| Notificaciones | 55 | Recepción física confirmada; sin renovación ni eventos reales |
| Independencia de Telegram | 30 | 2 de 14 tareas independientes |
| Calidad de pruebas | 35 | Nada contra servicios reales |
| Rendimiento | 50 | *Evidencia insuficiente* |
| Escalabilidad | 35 | Altas manuales, imágenes en BD |
| Documentación | 40 | Abundante pero desactualizada |
| Beta privada | 30 | Bloqueada por seis hallazgos |
| Lanzamiento público | 10 | Requiere además dominio, SMTP, roles, borrado, observabilidad |

## 17. Plan de correcciones recomendado

- **Fase 0 (hoy, configuración):** AUD-01 y AUD-02 en el panel de Supabase; rescatar la cuenta invitada antes del 14-12-2026 20:03 UTC; congelar PR #11; activar contraseñas filtradas.
- **Fase 1 (beta privada):** AUD-04 → AUD-03/AUD-25 → AUD-05 → AUD-07 → AUD-06/AUD-09 → AUD-11 → AUD-18 → AUD-12/AUD-13 → AUD-15 → AUD-21 → AUD-23. Salida: tres externos completan alta, uso y recuperación en real sin SQL manual.
- **Fase 2 (antes de público):** AUD-08, AUD-10, AUD-16, AUD-17, AUD-19, AUD-20, AUD-22, AUD-24, AUD-27, exportación y borrado, dominio, planes de pago, restauración probada.
- **Fase 3:** AUD-14, AUD-28 a AUD-33.

## 18. Acciones que requieren autorización del propietario

Configuración de Supabase Auth (URL, plantillas, SMTP, contraseñas filtradas); rescate o eliminación de la cuenta invitada; elección de proveedor de correo y dominio; aplicar migraciones o `REVOKE`; rotar claves; cambiar variables o crear proyectos en Vercel; pausar o sustituir tareas Cron; fusionar PR.

## 19. Acciones que Codex puede realizar de forma segura

En ramas nuevas desde `nexo/beta`, con PR, pruebas y sin tocar servicios reales:

- Manejo de retornos de Auth en `telegram/app/beta-access.js` y limpieza del fragmento en `telegram/app/main.js:6395` (AUD-04).
- Activación idempotente y reinvitación de cuentas existentes en `telegram/lib/beta-auth.js` y `telegram/lib/invitados.js`, con migración propuesta sin aplicar (AUD-03, AUD-25).
- Quitar la condición de bandera de invitados para el propietario en `telegram/api/img.js:32` y alinear con el esquema real (AUD-11).
- Retirar Quiniela, Retos, Práctica y Opiniones de `telegram/app/navigation.js` (AUD-18).
- `pushsubscriptionchange` en `telegram/sw.js` y cierre de filas huérfanas (AUD-23).
- Limitador de frecuencia propuesto (AUD-15).
- Diseño y pruebas en PGlite de la migración de identidad y roles (AUD-06, AUD-09).
- Supabase CLI local con Mailpit para pruebas de Auth reales (AUD-07).
- Actualizar `docs/MATRIZ-FUNCIONAL.md` con columna de evidencia A–E (AUD-12).

## 20. Recomendación final

**Continuar con refactorización parcial.** La base de seguridad y datos justifica conservar la arquitectura. Replantear dos módulos antes de invitar a nadie: **autenticación e invitaciones** (`telegram/lib/beta-auth.js`, `telegram/lib/invitados.js`, `telegram/app/beta-access.js`) e **identidad y permisos** (tablas `privado.nexo_*_permisos`, `nexo_v1_cuentas`, `nexo_beta_invitados`). El resto (frontend monolítico, CSS, Storage, Telegram) puede abordarse después de un piloto real con tres personas. No añadir funcionalidades hasta que ese piloto deje evidencia A.
