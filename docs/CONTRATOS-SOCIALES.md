# Contratos funcionales de Nexo

## Operaciones personales vigentes

Todas pasan por `POST /api/web` con JSON y origen propio. El Preview histórico exige rama, commit, alias, proyecto Supabase, huella del respaldo y credenciales autorizados. La identidad proviene de la cookie `__Host-nexo` y de una sesión vigente. PostgreSQL vuelve a resolver el dueño de la sesión y comprueba el permiso de escritura.

| Operación | Datos | Resultado |
| --- | --- | --- |
| `perfil` | Sin identificador de propietario en el cliente | Perfil propio y `capacidades_personales` en Fase 5 |
| `perfil_ver` | `uid` público existente | Forma histórica. Incluye los cambios y capacidades personales únicamente cuando el perfil pertenece a la sesión |
| `perfil_texto` | `perfil: { nombre, frase, bio }` | `{ok:true}`. Nombre de 2 a 50 caracteres, frase de hasta 40 y biografía de hasta 140 |
| `tema` | `tema` con los campos modificados | `{ok:true}`. Parche de preferencias, hasta 8 KB |
| `sugerir` | `texto` de búsqueda | Candidatos de ESPN. En Fase 5 requiere capacidad `fav` |
| `fav` | `{k, intensidad}`. Una `k` vacía quita el equipo | `{equipo_fav}`. El servidor busca y normaliza el equipo según su identificador de proveedor |

Los estados incluyen `400` para validación, `401` para sesión ausente, `403` para permiso insuficiente, `409` para función cerrada y `503` para servicio no disponible. El cliente usa las capacidades para presentar acciones. El servidor y la base ejercen el control efectivo.

`tema` mantiene las claves `estilo`, `preset`, `acento`, `modo`, `fondo`, `fuerza`, `letra`, `esquinas`, `favs`, `ocultos`, `inicio` e `inicioOcultas`. Un parche omite los campos que el usuario dejó intactos. Los valores nulos explícitos limpian una selección. El fondo acepta las imágenes que usa la galería actual de Wikimedia y ESPN. El estado del dispositivo se conserva cuando falla la sincronización.

## Medios y bandeja preparados para su propio permiso

| Operación | Datos | Resultado |
| --- | --- | --- |
| `avatar` | `imagen` como JPEG de 240 × 240, máximo 64 KiB, o `null` | `{ok:true}`. La imagen se regenera en servidor y se devuelve en `perfil_ver.foto` solo para el propietario |
| `portada` | `imagen` como JPEG de 1200 × 450, máximo 190 000 bytes, o `null` | `{ok:true}`. Se devuelve únicamente al propietario en `perfil_ver.perfil.portada_foto` |
| `bandeja` | Sin identificador de cuenta | `{lista,no_leidas,permisos}` con las 80 entradas más recientes y el contador de 30 días. En la nueva bandeja, `lista[].id` es un entero positivo representado como texto |
| `bandeja_n` | Sin identificador de cuenta | `{n}` con el conteo de la cuenta actual |
| `bandeja_leer` | `{id}` | `{ok:true}`. Si el ID no corresponde a la cuenta, no se modifica ninguna fila |
| `bandeja_leer_todo` | `{}` | `{ok:true}`. Guarda confirmaciones de los avisos propios no leídos existentes en la transacción |

Las dos escrituras de avisos exigen permisos diferentes. Las confirmaciones quedan en Nexo y se combinan con las lecturas históricas de Bitácora. Los recursos privados usan `Cache-Control: private, no-store` en las rutas correspondientes. Las funciones requieren las migraciones y la configuración indicadas en [Transición operativa](TRANSICION-OPERATIVA.md).

## Publicaciones permanentes preparadas

| Operación | Datos | Resultado |
| --- | --- | --- |
| `publicaciones_nexo` | `{cursor?}`. Reenviar el objeto `{id,creada}` devuelto en `siguiente`, conservando la precisión de la fecha | `{lista,siguiente,permisos}`. Hasta 20 publicaciones propias o visibles a la comunidad cerrada |
| `publicar_permanente` | `{id,texto,enlace,visibilidad}`. Generar el UUID antes de enviar y reutilizarlo al reintentar la misma publicación | `{id}` |
| `editar_publicacion` | `{id,version,texto,enlace,visibilidad}` | `{id}` tras cambiar exactamente la versión presentada por el cliente |
| `archivar_publicacion` | `{id,version}` | `{id}`. Retira la publicación del feed y conserva la fila |

`texto` es texto plano de hasta 1 000 caracteres. `enlace` admite una URL HTTPS de hasta 500 caracteres o `null`. La opción predeterminada es `privada`. `comunidad` se limita a sesiones de cuentas vinculadas en este Preview. Una versión anterior devuelve `409`. Si se alcanzan cinco creaciones nuevas en un minuto, la siguiente devuelve `429`. Las publicaciones permanentes carecen de campos económicos y de acceso al historial privado de la Bitácora.

## Comentarios preparados

- `comentarios_nexo` recibe `{publicacion,padre?,cursor?}` y devuelve `{lista,siguiente,comentar,archivar}`. La lista tiene hasta 20 entradas cronológicas del nivel solicitado. `padre` omitido o nulo devuelve comentarios principales.
- `comentar` recibe `{publicacion,padre?,id,texto}`, con UUID de reintento y texto plano de 1 a 500 caracteres. Devuelve `{id}`. La novena creación dentro de un minuto recibe `429`.
- `archivar_comentario` recibe `{publicacion,padre?,id}` y devuelve `{id}` al archivar un comentario propio. Responde con el mismo error cuando el recurso falta o pertenece a otra cuenta.
- El servidor devuelve `403` si la publicación, el hilo o el permiso requerido no están disponibles para la sesión. `publicaciones_nexo` incluye `comentarios:true` solo cuando la función está habilitada en el Preview.

## Límites para los siguientes contratos

- Usar la cuenta verificada como actor. El identificador público de una persona sirve para apuntar a un recurso, y la sesión determina si puede actuar sobre él.
- Mantener el monto y el cobro privados. El uso compartido voluntario necesita un permiso específico de la publicación y pruebas con otra cuenta.
- Usar claves de proveedor para el equipo y la competición. Conservar los identificadores históricos y sus relaciones.
- Consultar historias por fecha de vigencia. Aplicar la retención con una tarea explícita y verificable.
- Paginación cronológica mediante cursor estable de fecha e identificador. Autorizar la visibilidad y los bloqueos antes de devolver elementos.
- Conservar la forma de los contratos vigentes mientras se extrae el feed de `app/main.js`. Incorporar relaciones, moderación y comentarios con pruebas de acceso cruzado antes de abrir el registro.

## Perfil y relaciones de Nexo Social

Todas las operaciones conservan `POST /api/web`, la cookie de sesión, el cuerpo `{op,datos}` y la protección del Preview. Los IDs de perfiles sociales son UUID generados para Nexo. La API no entrega el UUID de Auth ni el identificador histórico de Bitácora. Un perfil empieza privado y solo aparece en búsqueda si su titular lo elige.

| Operación | Datos | Resultado |
| --- | --- | --- |
| `social_perfil_leer` | `{id?}` sin ID para consultar el perfil propio | `{mio,perfil,permisos}`. Un perfil ajeno privado conserva nombre y alias. La biografía, el contenido y los contadores requieren seguimiento aceptado |
| `social_perfil_guardar` | `{consulta,privado,descubrible}`. `consulta` es el alias de 3 a 24 letras minúsculas, números o guion bajo | `{ok:true}` o `409` si otro perfil usa el alias |
| `social_personas` | `{modo,consulta?,despues?}` con `buscar`, `seguidores`, `seguidos`, `solicitudes` o `bloqueados`. La búsqueda usa prefijos de alias | `{lista,siguiente}` con hasta 30 perfiles. Las listas de relaciones son de la cuenta actual |
| `social_seguimiento` | `{id,modo}`. `seguir` o `dejar` | `{ok:true}`. Seguir a un perfil privado crea una solicitud. Repetir la misma operación abierta no genera otro aviso |
| `social_responder` | `{id,modo}`. `aceptar` o `rechazar` | `{ok:true}` solo para el receptor de una solicitud pendiente. Repetir una decisión ya resuelta devuelve `409` |
| `social_bloqueo` | `{id,modo}`. `bloquear` o `desbloquear` | `{ok:true}`. El bloqueo retira los seguimientos en ambos sentidos y los oculta mutuamente en Nexo Social |

## Feed, guardados y moderación

- `publicaciones_nexo` admite `modo` con `cronologico`, `seguidos`, `guardados` o `perfil`. El último exige `perfil` con el UUID social. La lista conserva el cursor de fecha e ID de 20 elementos. Cada publicación puede incluir `autor_id` y `guardado`.
- `privada` en una publicación significa solo su autor. `comunidad` respeta además la privacidad del perfil del autor, las relaciones aceptadas, los bloqueos, el archivo y las decisiones de moderación. Guardar una publicación no concede acceso si después cambia su audiencia. La cuenta puede acceder a su archivo histórico desde la misma rama cuando Nexo Social está habilitado.
- `social_guardado` recibe `{id,modo}` con `guardar` o `quitar`. Un guardado es privado de la cuenta.
- `social_reporte` recibe `{id,tipo,motivo,detalle?}`. Los tipos son `perfil`, `publicacion` y `comentario`. Los motivos son `acoso`, `spam`, `contenido` y `otro`. Detalle de hasta 500 caracteres. La repetición de la misma cuenta y objetivo no duplica reportes.
- `social_moderacion` recibe `{modo}` con `pendiente` o `resuelto` y devuelve hasta 50 reportes recientes. `social_moderar` recibe `{id,modo}` con `descartado`, `ocultado` o `restaurado`. Exige permiso de moderación y excluye los reportes que implican al propio moderador como reportante o autor del contenido.
- Las decisiones persisten en una bitácora de moderación. Ocultar afecta la visibilidad del perfil, publicación o comentario sin eliminar sus datos. El feed, los guardados, los hilos y los avisos verifican la visibilidad vigente.

## Avisos de interacción

La bandeja existente incluye seguimientos, solicitudes pendientes, solicitudes aceptadas, comentarios y respuestas. Los IDs sociales usan el prefijo `social:` seguido de un UUID. `bandeja_leer` y `bandeja_leer_todo` conservan sus permisos y funcionan para ambos tipos de aviso. `social_tipo` identifica la acción de origen. Una solicitud de seguimiento abre la lista de solicitudes en Perfil. Los conteos se calculan por usuario. Los avisos de Nexo Social se entregan en la aplicación.
