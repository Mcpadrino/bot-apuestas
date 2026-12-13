# Matriz funcional de Nexo

El estado operativo describe el Preview autorizado posterior al PR #7, SHA `93b5371`. Las capacidades de invitación y el escritor independiente de Progol se prueban aparte.

| Ventana o control | API, almacenamiento o proveedor | Estado | Comprobación o límite |
| --- | --- | --- | --- |
| Acceso por correo, salida, sesión | `web → Supabase Auth → nexo_v1_identidad` | Operativa | Dos sesiones reales de la cuenta histórica verificadas en Beta. |
| Verificación, recuperación y cambio de contraseña | `nexo_confirmar`, `nexo_recuperar`, `nexo_restablecer`, `nexo_cambiar_clave` | Parcialmente operativa | Contratos con pruebas aisladas. Entrega de correo pendiente de una prueba autorizada. |
| Registro, bienvenida y administración de invitaciones | `registro`, `nexo_activar_invitado`, `nexo_fase8_invitados` | Implementada pero deshabilitada | Las identidades nuevas se aíslan de V1. Falta verificar correo real a una dirección externa y aprobar la migración, la activación y el permiso de invitador. La moderación usa su autorización propia. |
| Bitácora propia de invitados | `nexo_beta_bitacora` | Implementada pero deshabilitada | Permiso individual, sesión de invitado y contrato de registros propio. Probada con dos titulares ficticios. La migración y el acceso siguen en revisión. |
| Acceso heredado | Bot y comandos de cuenta | Dependiente de Telegram | Solo para el flujo heredado. Beta inicia sesión directamente por correo. |
| Inicio, módulos y equipo favorito | `home.js`, `fav`, preferencias locales | Operativa | Casos de navegación, apariencia y permisos personales cubiertos. Depende de la disponibilidad de las fuentes externas. |
| Marcadores públicos y autenticados, fechas y fichas | `/api/hoy`, `/api/deportes` | Operativa | La prueba móvil incluye estados de error recuperable y detalle. |
| Clasificaciones, noticias, calendario y archivo | `/api/deportes`, `/api/noticias`, `archivo` | Solo consulta | Fuente deportiva en vivo y archivo existente. Cuotas, licencia y disponibilidad condicionan cobertura. |
| Bitácora, Mis apuestas, Historial y estadísticas, Excel | `todas`, `movimientos`, exportación local | Solo consulta | Vista personal y exportación del historial existente. |
| Registro personal, edición, resultado, archivo reversible y CSV | `bitacora_personal`, `nexo_fase8_bitacora` | Operativa para luis | Escrituras y lecturas entre sesiones verificadas con reversión. Estadísticas de activos, paginación y CSV. El historial de V1 conserva su exportación anterior. |
| Depósitos y retiros personales | `bitacora_personal` con capacidad `movimientos` | Operativa para luis | Registra movimientos ocurridos. Sin efecto sobre la banca histórica ni transferencias. |
| Seguimiento de señales, Comparador y Análisis de rendimiento | `senales`, `conviene`, `cotizar`, `votar`, `banca`, simuladores locales | Parcialmente operativa | Señales y cálculos locales disponibles. Cotización, votación y otras operaciones heredadas excluidas de la lista histórica. |
| Laboratorio, modelos, líneas y Modelo vs. mercado | `guru`, `archivo`, `analisis`, `lineas`, `lib/historico` | Solo consulta | Consultas y evaluación estadística conservadas. Las tareas de escritura siguen en Bitácora. |
| Melate y Progol | `/api/melate`, `/api/automatizacion` | Solo consulta en la web | Melate ya se actualiza de forma independiente. Progol conserva su escritor actual y tiene una alternativa probada en base aislada. |
| Publicación permanente con enlace, foto y visibilidad | `nexo_fase5_publicaciones`, `/api/img` | Operativa | Pruebas de creación, acceso por sesión, edición y archivo. La activación protege fotos y publicaciones privadas. |
| Comentarios, respuestas y archivo | `nexo_fase5_comentarios` | Operativa | Sesiones ficticias y pruebas de acceso cruzado. |
| Relaciones, solicitudes, búsqueda, guardados, reportes y moderación | `nexo_fase5_social` | Operativa | RLS y permisos verificados en base aislada. Moderación restringida a cuentas autorizadas. |
| Alta de alias y privacidad | `social_perfil_guardar` | Operativa | Vista previa y normalización en el formulario. El conflicto se comprueba de forma atómica al guardar. |
| Historias y reacciones | `nexo_v1_comunidad`, `interacciones`, `nexo_fase8_interacciones` | Habilitadas para luis, requieren alias social | Se probaron historias privadas, archivo y «Me gusta» con un perfil temporal revertido. La cuenta real aún debe elegir su alias. Las mutaciones antiguas siguen bloqueadas. |
| Quiniela, retos, práctica y opiniones | RPC de `web` | Implementada pero deshabilitada | Las rutas visuales existen. Sus operaciones autenticadas quedan fuera de la lista histórica. |
| Perfil, bio, avatar y portada | `nexo_fase5_personal`, `nexo_fase5_medios` | Operativa | Límites de imágenes y permisos específicos verificados. |
| Personalización y estilos históricos | `nexo_fase5_personal`, `nexo_fase7_experiencia`, `localStorage` | Operativa | Cuatro experiencias, persistencia local y sincronización comprobadas en Beta. |
| Bandeja, contador, marcado individual y masivo | `nexo_fase5_avisos`, `nexo_fase5_social` | Operativa | Conserva historial y lectura heredada. Prueba móvil del contador y el marcado. |
| Preferencias Push, dispositivos, prueba y resumen | `push_*`, `avisos_set`, `lib/push.js`, `sw.js` | Parcialmente operativa | Beta solo lee configuración y dispositivos heredados. Altas, bajas y cambios bloqueados. El resumen existente puede incluir cifras privadas. |
| Web Push independiente de Nexo | `push_nexo`, `nexo_fase8_push_job`, Cron `nexo-fase8-push` | Operativa para luis | El propietario confirmó la recepción en Galaxy S25+. El diagnóstico preserva suscripción, fecha, intento, HTTP y recepción local. |
| Web Push de resultados, noticias y cambios de contraseña | `nexo_fase8_push_eventos_usuario`, `nexo_fase8_push_eventos_job` | Habilitado para luis con elección explícita | PR #7 publicado. Se probaron productores, consentimiento, silencio y deduplicación con datos controlados. Queda pendiente observar cada tipo en un ciclo real elegido por el propietario. |
| PWA y shell sin conexión | `sw.js`, manifest, aviso de actualización | Operativa | Prueba de actualización y limpieza de caché en Chromium. Recepción Push e instalación física pendientes. |
| Accesos Hoy, Historial y herramientas en menú e Inicio | `navigation.js`, `data-v`, fragmentos | Redundante | Compartían destinos con la navegación primaria y usaban nombres distintos según la entrada. |
| Tienda, mascota, minijuegos y LoL | Vistas heredadas y RPC históricas | Obsoleta en la navegación Beta | Sin destinos en el enrutador Liquid. Código de V1 preservado. |
| Portabilidad completa y eliminación de cuenta | Sin contrato para el proyecto compartido | Pendiente de implementación | Separar contenido personal y datos deportivos compartidos antes de implementar. |

Operaciones secundarias agrupadas por responsabilidad, como seleccionar el modo de feed, buscar, paginar, editar, confirmar el archivo y salir de una ventana, quedan bajo su ventana de origen. La presencia en el código o en una pantalla no certifica acceso en Beta.

## Herramientas heredadas

| Herramienta | Valor y decisión |
| --- | --- |
| Quiniela | Conservar como dinámica social gratuita de calendario real y tabla compartida. Su activación requiere contrato propio y separación de la entrega al bot. |
| Retos | Mantener como candidato a interacción voluntaria sin premio económico. Comparte solicitudes y avisos con relaciones sociales. Su corte debe aprovechar dichos controles. |
| Práctica | La simulación sirve en Laboratorio. El historial virtual y la clasificación duplican conceptos de Bitácora y quiniela. Conservar los datos y limitar el esfuerzo futuro a la simulación sin competición económica. |
| Opiniones | Mantener como feedback del producto, con estado y responsables. El contenido deportivo general pertenece al feed, y el contenido infringente a reportes existentes. |
| Mascota, tienda, minijuegos y LoL | Se conservan en el código histórico. Quedan fuera del enrutador, el menú y el selector de favoritos de la navegación Beta. |
