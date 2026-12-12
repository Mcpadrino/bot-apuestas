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
