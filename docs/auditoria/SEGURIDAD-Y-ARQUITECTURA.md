# Seguridad y arquitectura

SHA auditado: `654a539`. Fecha: 13-12-2026. Ningún secreto se reproduce en este documento. Las ubicaciones se indican por archivo, tabla o nombre de variable.

## 1. Riesgos de seguridad clasificados

Impacto y probabilidad: Alto / Medio / Bajo. Evidencia: A real · C código o pruebas · H hipótesis.

| ID | Riesgo | Impacto | Prob. | Evid. | Ubicación |
| --- | --- | --- | --- | --- | --- |
| AUD-08 | 17 funciones heredadas `SECURITY DEFINER` (`web`, `admin`, `bot`, `comunidad`, `mas`, `guru`, `jugar`, `melate`, `notif`, `opinion`, `perfiles`, `resultados`, `senal`, `terminos`, `torneo`, `extras`, `conviene`) ejecutables por `anon` vía `/rest/v1/rpc/*`. Todas comprueban `p_clave` contra `privado.secretos` con `=` (no en tiempo constante). Quien obtenga esa clave lee y modifica datos de todas las cuentas V1 | Alto | Baja hoy (clave larga, no filtrada); aumenta con cada sistema que la guarda (bot, GitHub Actions, Vercel producción, Vercel Beta, Cron) | A | Advisor `anon_security_definer_function_executable`; `pg_proc` |
| AUD-08b | `privado.secretos` contiene en texto plano la clave del bot, un token de GitHub (usado por `privado.disparar`) y la clave privada VAPID. No hay acceso por `anon` ni `service_role`, pero un volcado de la BD o un rol con acceso al esquema expone las tres | Alto | Baja | A | `privado.secretos` (3 filas; valores no consultados) |
| AUD-22 | `anon` y `authenticated` tienen `SELECT, INSERT, UPDATE, DELETE, TRUNCATE…` en 27 tablas públicas V1. La única barrera es RLS sin políticas. Un `ALTER TABLE … DISABLE ROW LEVEL SECURITY` accidental expone todo | Alto | Baja | A | `information_schema.role_table_grants` |
| AUD-15 | Sin límites propios en `login`, `nexo_recuperar`, `registro`. Las peticiones a Auth salen de Vercel: los límites por IP de Supabase se aplicarían a las IP del servidor, no a las del atacante | Medio | Media | C + H | `lib/beta-auth.js:83-150` |
| AUD-16 | Sin `Content-Security-Policy`, `frame-ancestors` ni `Permissions-Policy`. 217 inserciones HTML en `main.js` dependen de escapar siempre con `h()` | Medio | Baja-Media | C | `telegram/vercel.json` |
| AUD-29 | Protección contra contraseñas filtradas desactivada en Auth; extensión `pg_net` en `public` | Bajo | Baja | A | Advisors |
| AUD-24 | Proyecto compartido: V1, bot, Nexo, Cron y secretos en el mismo proyecto. La organización contiene también otros proyectos | Alto | Baja | A | Supabase |
| AUD-03 | Un error en la activación deja cuentas confirmadas fuera del sistema (riesgo de integridad y soporte, no de confidencialidad) | Medio | Alta | A | `lib/beta-auth.js:121-135`, `lib/invitados.js:43` |

### Controles verificados como correctos

| Control | Evidencia |
| --- | --- |
| RPC nuevas solo `service_role`, `SECURITY DEFINER` con `search_path=''` | `pg_proc` (A) |
| RLS activa en las 63 tablas de `public` y `privado` | Advisor (A) |
| Cookie `__Host-nexo`: `HttpOnly; Secure; SameSite=Strict; Path=/` | `lib/beta-auth.js:23-27` |
| Mutaciones exigen `content-type: application/json` y `Origin` = host | `lib/beta-auth.js:29-37`, `api/web.js:102` |
| Tokens de sesión: 32 bytes aleatorios, solo se guarda su SHA-256 | Migración de invitaciones y V1 |
| Secretos de trabajos comparados en tiempo constante | `lib/runtime.js:66-71` (`secretMatches`) |
| Imágenes reprocesadas con `sharp`, sin metadatos, dimensiones acotadas | `lib/profile-image.js` |
| Push con texto genérico y destino opaco | `lib/push-nexo.js:95-104` |
| Service Worker no almacena `/api` | `telegram/sw.js` |
| Sin secretos en el repositorio ni en su historial | `git grep` y `git log -p` con patrones de claves |
| `npm audit`: 0 vulnerabilidades | Ejecución |
| Previews sin protección SSO: correcto para invitados; las ramas antiguas carecen de la clave dedicada en las variables por rama consultadas | Vercel (A parcial: solo se revisaron `nexo/beta` y `nexo/fase7-integracion-liquid`) |

### Comprobaciones específicas solicitadas

| Tema | Resultado |
| --- | --- |
| IDOR | Las RPC nuevas derivan el actor de la sesión (`social_actor`, huella del token) y no aceptan autor del cliente. Sin IDOR encontrado |
| CSRF | Protegido (origen + SameSite Strict) |
| Inyección SQL | No se observó SQL dinámico en RPC nuevas |
| Exposición de metadatos | Imágenes sin EXIF. Los errores no revelan existencia de correos |
| Caché de datos privados | Respuestas con `no-store`; imágenes con `private, no-store` |
| Abuso de invitaciones | 15 por invitador y día; reserva de 3 minutos; código vinculado a la huella del correo |
| Privilegios administrativos | Una sola cuenta con permiso de invitador y de moderación. Sin doble confirmación para suspender |
| Eliminación de cuentas | No existe. Referencias a `auth.users` sin `ON DELETE` |

## 2. Deuda técnica

| Área | Deuda | Coste de mantenerla |
| --- | --- | --- |
| Frontend | `telegram/app/main.js` 7.411 líneas, 534 KB; V1 y Nexo mezclados; estado global | Cada cambio en una vista arriesga otras; difícil para nuevos desarrolladores |
| CSS | `global.css`, `nexo.css`, `liquid.css`, `experiencias.css` apiladas; 39 `!important` | Regresiones visuales entre experiencias |
| API | `api/web.js` con 66 operaciones y tres caminos de identidad | Cada operación nueva necesita decidir 3 × N banderas |
| Migraciones | Directorios por fase; historial de Supabase incompleto (7 de unas 20 migraciones Nexo registradas, con versiones distintas a los nombres de archivo) | No se puede reconstruir el esquema real desde el repositorio con garantías |
| Permisos | 3 tablas de capacidades por fase + invitadores + permisos de Bitácora de invitados | Altas manuales; inconsistencias |
| Documentación | 41 documentos con estados por fase; varios sustituidos por otros sin marca de obsolescencia | Decisiones sobre información falsa |
| Scripts Python V1 en la raíz | Escritores que dependen del bot | Bloquean la independencia |

## 3. Decisiones cuestionables

| Decisión | Por qué se tomó (inferido) | Problema | Recomendación |
| --- | --- | --- | --- |
| Fijar el SHA autorizado en `NEXO_V1_COMMIT` | Evitar que un commit no revisado use datos reales | Publicación manual con script PowerShell; sesión inválida en otros alias | Proteger con revisión del PR y despliegues de producción en un dominio propio; quitar el SHA |
| Beta como Vercel Preview | No tocar el despliegue de producción del bot | Alias largo, límites de Preview, depende de la rama | Proyecto Vercel separado para Nexo con su dominio de producción |
| Identidad de invitado paralela | No mezclar invitados con la Bitácora V1 | Duplica cada funcionalidad; invitados sin Comunidad ni Bitácora | Identidad canónica con roles; vínculo V1 como atributo |
| Una bandera por fase | Activación gradual reversible | 15 banderas para un usuario; combinaciones no probadas | Banderas por producto, con fecha de retirada |
| Pruebas de Auth con `fetch` simulado | Rapidez y aislamiento | No detectan configuración real | Añadir prueba de humo contra un proyecto Supabase de pruebas |
| Imágenes en Postgres | Reutilizar el modelo V1 | Crecimiento de BD; sin CDN | Supabase Storage privado con URL firmadas |
| Declarar «Operativa» tras transacciones revertidas | Evitar datos de prueba en real | La documentación sugiere uso real inexistente | Distinguir A/B/C/D en toda la documentación |

## 4. Propuesta de simplificación (sin reconstrucción)

### 4.1 Identidad canónica y roles

```text
auth.users (id)                    ← única identidad
privado.perfiles (auth_id PK, alias, nombre, privacidad, tema, experiencia, equipo,
                  legacy_usuario NULL → public.usuarios, estado: activo|suspendido|baja)
privado.roles (auth_id, rol: miembro|moderador|admin|propietario)
privado.capacidades_rol (rol, capacidad)            ← catálogo único
privado.capacidades_extra (auth_id, capacidad)      ← excepciones explícitas
privado.sesiones (hash, auth_id, vence)             ← un único almacén
```

- `miembro` obtiene por defecto perfil, Comunidad, Bitácora propia y Push. Se acaban las altas manuales.
- La cuenta del propietario conserva `legacy_usuario` para leer su Bitácora V1; nadie más puede tenerlo sin acción explícita del propietario.
- `nexo_v1_cuentas`, `nexo_beta_invitados` y las tres tablas de capacidades se migran a este modelo con vistas de compatibilidad durante la transición. No se borra ningún dato.

### 4.2 Banderas

Reducir a banderas de **producto** con dueño y fecha de retirada: `NEXO_ALTAS` (abrir invitaciones), `NEXO_COMUNIDAD`, `NEXO_PUSH`. Eliminar las banderas de fases ya activas para el propietario.

### 4.3 Despliegue

Proyecto Vercel dedicado a Nexo (desde el mismo repositorio, raíz `telegram/`) con dominio de producción. Guardas por `VERCEL_ENV=production` y proyecto, no por SHA. Previews sin claves de producción.

### 4.4 Lo que **no** conviene simplificar

- `service_role` exclusivo en RPC nuevas.
- Cookie `__Host-` estricta y comprobación de origen.
- Reprocesamiento de imágenes.
- Reversiones transaccionales documentadas para cada corte.

## 5. Funcionalidades a retirar de la navegación (sin borrar datos)

Quiniela, Retos, Práctica, Opiniones, LoL, juegos, tienda, mascota y los modos heredados del Comparador que devuelven 409. Mantener tablas y RPC; ocultar rutas y accesos.

## 6. Inventario de automatizaciones

Estado de Cron consultado el 13-12-2026. «Éxito» en `cron.job_run_details` solo significa que la orden SQL terminó; con `pg_net` la petición HTTP es asíncrona.

| Tarea | Frecuencia (UTC) | Responsabilidad | Escritor actual | Dep. Telegram | Tablas afectadas (según docs y código) | Riesgo de duplicación | Idempotencia | Reintentos | Observabilidad | Reversión |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `alertas-manana` | `0 13 * * *` | Escanear mercado y avisar | GitHub `alertas.yml` → `bot_apuestas.py escanear --telegram` | Sí (envío y errores) | `senales`, `cotizaciones` | Medio (dos franjas) | No documentada | No | Solo logs de Actions | Pausar Cron |
| `alertas-tarde` | `0 0 * * *` | Igual | Igual | Sí | Igual | Medio | No documentada | No | Igual | Igual |
| `guru-manana` | `25 13 * * *` | Pronósticos | `pronosticos.yml` → `pronosticos.py` | Sí (token como credencial y envío) | `pronosticos` | Medio | Parcial | No | Actions | Pausar Cron |
| `guru-tarde` | `25 0 * * *` | Igual | Igual | Sí | Igual | Medio | Parcial | No | Actions | Igual |
| `guru-excel` | `45 13 * * *` | Excel Gurú | `guru_excel.yml` | Sí (entrega) | Lectura | Bajo | Sí (solo lectura) | No | Actions | Pausar |
| `resultados-15min` | `2,17,32,47 0-7,12-23 * * *` | Resultados, archivo, cierre | `resultados.yml` → `resultados.py` | Sí (rutas del bot y avisos) | `archivo`, `apuestas`, `avisos_bandeja` | Alto (dos tareas, mismo escritor) | Por ID de evento (según docs) | No | Actions | Pausar |
| `resultados-madrugada` | `17 8-11 * * *` | Igual | Igual | Sí | Igual | Alto | Igual | No | Actions | Igual |
| `resumen-lunes` | `0 3 * * 1` | Resumen semanal | `resumen.yml` | Sí | Lectura | Bajo | No | No | Actions | Pausar |
| `respaldo-mes` | `7 15 1 * *` | Respaldo mensual | `respaldo.yml` → `respaldo.py` | Sí (entrega privada) | Lectura | Bajo | Sí | No | Actions | Pausar |
| `melate-registro` | `7 * * * *` | Sorteos Melate | `GET bot-apuestas-telegram.vercel.app/api/melate` (producción) | No, pero depende del despliegue de producción | `melate_registro` | Bajo | Sí (clave juego/concurso/teoría) | Siguiente hora | `net._http_response` (efímero) | Pausar |
| `progol` (pausada) | `23 1,7,13,19 * * *` | Progol V1 | `progol.yml` | Sí | `progol` | Alto si se reactiva junto a la nueva | — | — | — | Ver abajo |
| `nexo-progol-operativo` | `23 1,7,13,19 * * *` | Progol independiente | `privado.nexo_progol_despachar()` → Actions → `/api/automatizacion` Beta | No (usa GitHub) | `progol` | Bajo (histórica pausada) | Sí (probada) | Siguiente franja | Actions + BD | `supabase/fase8/revertir-progol-despacho.sql` |
| `resumen-push` | `1 * * * *` | Resumen Push V1 | `POST bot-apuestas-telegram.vercel.app/api/telegram?resumen_push=1` con la clave del bot | Ruta del bot | `push_subs`, avisos | Medio | No documentada | No | `net._http_response` | Pausar |
| `nexo-fase8-push` | `* * * * *` | Cola Push Nexo | `POST` alias Beta `/api/automatizacion` | No | `privado.nexo_fase8_push_*` | Bajo (despacho con UUID) | Sí | Sí (estados `reintentar`) | Tabla de cola con HTTP | Retirar bandera o pausar |

Respuestas HTTP observadas (últimas 6 h, `net._http_response`): 360 × 200 del trabajador Push, 27 × 204, 6 × 200 de resumen y 6 × 200 de Melate. Ningún *timeout*.

### Qué dejaría de funcionar si se apagara el bot de Telegram

Alertas, pronósticos, Excel Gurú, resultados y archivo, resumen semanal, respaldo mensual y los avisos de error de todos esos procesos. **El despliegue de producción** del bot es además necesario para Melate y el resumen Push V1.

### Conservar, sustituir o simplificar

| Tarea | Recomendación |
| --- | --- |
| `nexo-fase8-push`, `nexo-progol-operativo`, `melate-registro` | Conservar (mover Melate a la API de Nexo cuando exista dominio propio) |
| `resultados-*` | Sustituir primero: es la fuente de Bitácora y de los avisos de resultados. Unificar en un único escritor con clave por evento |
| `guru-*`, `alertas-*` | Sustituir el transporte; mantener el cálculo en Python |
| `resumen-push`, `resumen-lunes` | Retirar al activar los avisos de Nexo |
| `guru-excel`, `respaldo-mes` | Sustituir el destino por almacenamiento privado (PR #11 empieza `respaldo.py`) |

## 7. Riesgos al incorporar usuarios nuevos

1. Ninguna persona externa puede completar el alta (AUD-01, AUD-05).
2. Si algo falla, la cuenta queda bloqueada sin autoservicio (AUD-03).
3. Cada nueva capacidad exige SQL manual (AUD-06).
4. No hay exportación completa ni borrado de cuenta.
5. Comunidad vacía y sin historial de moderación real.
6. Sin observabilidad para detectar que algo dejó de funcionar.
