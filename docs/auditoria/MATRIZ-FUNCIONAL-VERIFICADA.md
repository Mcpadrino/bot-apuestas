# Matriz funcional verificada

SHA auditado y publicado: `654a539`. Fecha: 13-12-2026. Sustituye para fines de decisión a `docs/MATRIZ-FUNCIONAL.md`, que describe `55b7235`.

## 1. Leyenda

**Estado**

- **No existe**
- **Incompleta**: existe pero falta una parte esencial.
- **Deshabilitada**: implementada, apagada por bandera, permiso o migración no aplicada.
- **Solo propietario**: funciona únicamente con la cuenta histórica y sus permisos individuales.
- **Solo ficticias**: probada con cuentas o datos ficticios, sin uso real.
- **Usuarios ordinarios**: disponible para una cuenta invitada estándar sin intervención manual.
- **Rota**: falla en el despliegue real.
- **No verificable**: no se pudo comprobar con el acceso disponible.

**Evidencia:** A real · B integración controlada · C pruebas unitarias o *mocks* · D implementada sin verificación · E no implementada.

**Datos reales:** recuento de filas en Supabase el 13-12-2026 cuando aplica.

## 2. Inventario por ventana

### Acceso y cuenta

| Función | Estado | Evid. | Datos reales / observación |
| --- | --- | --- | --- |
| Entrada por correo y contraseña (propietario) | Solo propietario | A | Registros de Auth del 13-12 (20:03 UTC). 7 sesiones vigentes |
| Salida | Solo propietario | C | Contrato probado con *mocks* |
| Cambio de contraseña | Solo propietario | C | Revoca sesiones Nexo y globales. Sin prueba real |
| Recuperación de contraseña | **No verificable** (probablemente rota) | C | Usa la *Site URL* (`localhost:3000`). Ver AUD-02 |
| Confirmación de correo por alta | Deshabilitada | C | El alta pública está cerrada |
| Invitación: crear, copiar enlace, listar | Solo propietario | A | 1 invitación creada en real |
| Invitación: el invitado pide el correo | Solo ficticias / buzón de prueba | A | Funcionó para el buzón de prueba (correo enviado) |
| Invitación: activación desde el correo | **Rota** | A | Enlace a `localhost:3000`, token consumido, 0 invitados activados |
| Bienvenida (nombre, privacidad) | Solo ficticias | C | 0 invitados reales |
| Revocar invitación | Solo propietario | C | 0 revocaciones reales |
| Suspender, reactivar, cerrar sesiones de invitados | Solo ficticias | C | 0 invitados |
| Registro de auditoría administrativa | Solo ficticias | C | — |
| Exportación de cuenta completa | No existe (PR #11 en borrador) | E | — |
| Eliminación de cuenta | No existe | E | Solo suspensión reversible |
| Gestión de dispositivos/sesiones por el usuario | Incompleta | D | Cierre de sesión global solo al cambiar contraseña |

### Inicio

| Función | Estado | Evid. | Observación |
| --- | --- | --- | --- |
| Noticias | Solo propietario / visitantes | C | Fuente ESPN pública |
| Historias de Nexo | Solo propietario (requiere alias social que no existe) | C | `nexo_fase8_historias`: 0 filas |
| Marcadores | Usuarios ordinarios y visitantes | C | `/api/hoy`, `/api/deportes` públicos |
| Equipo favorito | Solo propietario; invitado mediante `guestOperation` | C | — |
| Módulos y personalización de Inicio | Solo propietario | C | Permiso `tema` |

### Deportes

| Función | Estado | Evid. | Observación |
| --- | --- | --- | --- |
| Marcadores, resultados, calendario, competiciones | Usuarios ordinarios | C + D | Datos de ESPN sin contrato de licencia verificado |
| Clasificaciones, fichas de partido, equipos | Usuarios ordinarios | C | — |
| Archivo histórico | Solo propietario | A (datos) | `public.archivo` unas 11.500 filas, alimentado por el bot |

### Comunidad

| Función | Estado | Evid. | Datos reales |
| --- | --- | --- | --- |
| Feed histórico V1 | Solo propietario (lectura) | A | `public.publicaciones` 26 filas |
| Publicación permanente | Solo propietario | C | `nexo_fase5_publicaciones` 0 filas |
| Foto en publicación | **No existe en BD / rota en API** | Código + A | No hay columna de foto. `/api/img?post=` 404 (AUD-11) |
| Comentarios y respuestas | Solo propietario | C | 0 filas |
| Reacciones («Me gusta») | Solo propietario con alias | C | `nexo_fase8_reacciones` sin datos reales |
| Seguidores, seguidos, solicitudes | Solo propietario | C | 0 perfiles sociales |
| Guardados, búsqueda | Solo propietario | C | 0 perfiles |
| Privacidad, bloqueos, reportes, moderación | Solo propietario | C | 0 perfiles |
| Comunidad para invitados | Deshabilitada | C | Migración `20261213163000` no aplicada; bandera ausente |

### Bitácora

| Función | Estado | Evid. | Datos reales |
| --- | --- | --- | --- |
| Historial V1, estadísticas, Excel | Solo propietario (lectura) | A | Datos V1 |
| Registro personal, edición, resultado, archivo, restauración, CSV | Solo propietario | C | `nexo_fase8_bitacora` 0 filas |
| Movimientos (depósitos y retiros personales) | Solo propietario | C | 0 filas |
| Bitácora de invitados | Deshabilitada | C | `nexo_beta_bitacora_permisos` 0 activos; bandera ausente |
| Comparador / Seguimiento de señales | Solo propietario, lectura | C | Cotización y votación devuelven 409 |

### Laboratorio

| Función | Estado | Evid. | Observación |
| --- | --- | --- | --- |
| Modelos, Dixon-Coles, Elo, xG, evaluaciones, calibraciones | Solo propietario (lectura) | A (datos) + C | Escritores en GitHub Actions con el token del bot |
| Modelo frente al mercado | Solo propietario (lectura) | C | — |
| Melate | Usuarios ordinarios (lectura) | A | Cron horario vía dominio de producción |
| Progol | Usuarios ordinarios (lectura) | A | Escritor independiente con primer ciclo real verificado |

### Perfil y configuración

| Función | Estado | Evid. | Observación |
| --- | --- | --- | --- |
| Alias social | Solo propietario (sin usar) | C | 0 perfiles |
| Nombre visible, biografía | Solo propietario; invitado vía `perfil_texto` | C | — |
| Avatar y portada | Solo propietario | A (datos) + C | `nexo_fase5_medios` 184 KB |
| Experiencias visuales (4) y estilos históricos | Solo propietario; invitado vía `experiencia` | A según docs; C en esta auditoría | — |
| Notificaciones Push Nexo | Solo propietario | A | Recepción física documentada; cola con 2 entregas de prueba |
| Avisos de resultados, noticias, contraseña | Solo propietario, sin eventos reales | C | 0 eventos en cola |
| Horario de silencio y zona | Solo propietario | C | — |

### Administración y legado

| Función | Estado | Evid. | Observación |
| --- | --- | --- | --- |
| Panel admin V1 (`admin_panel`, `admin_invitar`…) | Deshabilitado en Beta | Código | Fuera de la lista de lecturas de transición |
| Quiniela, Retos, Práctica, Opiniones | Deshabilitadas, **pero navegables** | Código | Las acciones devuelven 409 (AUD-18) |
| Tienda, mascota, minijuegos, LoL | Fuera del enrutador | Código | Pantallas en `index.html` sin ruta |

## 3. Matriz de capacidades por identidad

Leyenda: ✔ permitido · ✖ prohibido · ⚑ depende de bandera · ✎ requiere asignación manual · — no aplica.

| Capacidad | Visitante | Invitado (activado) | Usuario autenticado ordinario* | Usuario histórico (propietario) | Moderador | Administrador (invitador) | Suspendido | Sesión revocada |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ver marcadores y deportes | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (como visitante) | ✔ (como visitante) |
| Melate y Progol (lectura) | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Perfil propio, tema, favorito, experiencia | ✖ | ✔ | — | ✎ (`perfil_texto`, `tema`, `fav`) | ✎ | ✎ | ✖ | ✖ |
| Avatar y portada | ✖ | ⚑ (`SOCIAL_INVITADOS`) | — | ✎ (`avatar`, `portada`) | ✎ | ✎ | ✖ | ✖ |
| Bitácora V1 privada del propietario | ✖ | ✖ | ✖ | ✔ (vinculación) | ✖ | ✖ | ✖ | ✖ |
| Bitácora personal propia | ✖ | ⚑ + ✎ (dos tablas) | — | ⚑ + ✎ (6 capacidades) | — | — | ✖ | ✖ |
| Publicar, comentar, archivar | ✖ | ⚑ (+ migración) | — | ⚑ + ✎ (5 capacidades) | — | — | ✖ | ✖ |
| Seguir, solicitudes, guardar, bloquear, reportar | ✖ | ⚑ (+ migración) | — | ✎ (6 capacidades) | — | — | ✖ | ✖ |
| Historias y reacciones | ✖ | ⚑ | — | ⚑ + ✎ (4) + alias | — | — | ✖ | ✖ |
| Moderar reportes | ✖ | ✖ | ✖ | ✎ (`social_moderar`) | ✎ | — | ✖ | ✖ |
| Crear, revocar invitaciones; suspender invitados | ✖ | ✖ | ✖ | ✎ (`nexo_beta_invitadores`) | — | ✎ | ✖ | ✖ |
| Push propio | ✖ | ⚑ (`SOCIAL_INVITADOS`) | — | ⚑ | — | — | ✖ | ✖ |
| Datos privados de otras cuentas | ✖ | ✖ | ✖ | ✖ (salvo moderación de reportes) | Reportes | Estado de invitados | ✖ | ✖ |

\* No existe hoy un «usuario autenticado ordinario» distinto de invitado: el alta pública está cerrada y Auth no crea identidad Nexo sin invitación.

### Observaciones

- **Redundancia:** «archivar» existe en `nexo_fase5_permisos`, `nexo_fase8_bitacora_permisos` y `nexo_fase8_interaccion_permisos`.
- **Asignación manual:** las 29 capacidades activas (19 + 6 + 4) pertenecen a la cuenta del propietario. Ninguna se concede automáticamente.
- **Suspensión:** solo existe para invitados (`nexo_beta_invitados.suspendida`). No hay suspensión para cuentas históricas ni roles.
- **Revocación:** borrar la fila de sesión invalida al instante (consulta por huella en cada petición).
- **Aislamiento del histórico:** verificado por código (`telegram/api/web.js:148-180`) y por pruebas C. No se intentó con una cuenta real porque no existe ninguna invitada activa.

## 4. Botones falsos, rutas redundantes y errores de persistencia

| Elemento | Problema | Referencia |
| --- | --- | --- |
| Quiniela, Retos, Práctica, Opiniones | Ruta visible; la acción devuelve 409 | `app/navigation.js`, `api/web.js` (`isMigrationRead`) |
| Foto en publicación permanente | Selector disponible para invitados futuros, servidor 404 | `api/img.js:32` |
| Alias `bitacora→resultados`, `mis-apuestas→normal` | Nombres internos distintos de los visibles | `app/navigation.js` |
| `lol`, `juegos` | Pantallas sin ruta | `index.html` |
| «Recuperar contraseña» | Envía un correo cuyo enlace probablemente lleva a `localhost` | `lib/beta-auth.js:147` |
| Fila Push de prueba del 13-12 05:54 | Pendiente para siempre | `privado.nexo_fase8_push_cola` |
