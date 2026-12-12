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

## Límites para los siguientes contratos

- Usar la cuenta verificada como actor. El identificador público de una persona sirve para apuntar a un recurso, y la sesión determina si puede actuar sobre él.
- Mantener el monto y el cobro privados. El uso compartido voluntario necesita un permiso específico de la publicación y pruebas con otra cuenta.
- Usar claves de proveedor para el equipo y la competición. Conservar los identificadores históricos y sus relaciones.
- Consultar historias por fecha de vigencia. Aplicar la retención con una tarea explícita y verificable.
- Paginación cronológica mediante cursor estable de fecha e identificador. Autorizar la visibilidad y los bloqueos antes de devolver elementos.
- Conservar la forma de los contratos vigentes mientras se extrae el feed de `app/main.js`. Incorporar relaciones, moderación y comentarios con pruebas de acceso cruzado antes de abrir el registro.
