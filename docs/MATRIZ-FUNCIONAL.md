# Matriz funcional de Nexo

Inventario del SHA Beta `0375bb4` anterior a los cambios de Fase 8. El estado describe el Preview autorizado. «Operativa» requiere evidencia en Beta o una prueba aplicable al mismo contrato. Las escrituras de prueba usan datos ficticios. Las comprobaciones pendientes se indican en la última columna.

| Ventana o control | API, almacenamiento o proveedor | Estado | Comprobación o límite |
| --- | --- | --- | --- |
| Acceso por correo, salida, sesión | `web → Supabase Auth → nexo_v1_identidad` | Operativa | Dos sesiones reales de la cuenta histórica verificadas en Beta. |
| Verificación, recuperación y cambio de contraseña | `nexo_confirmar`, `nexo_recuperar`, `nexo_restablecer`, `nexo_cambiar_clave` | Parcialmente operativa | Contratos con pruebas aisladas. Entrega de correo pendiente de una prueba autorizada. |
| Registro por invitación y administración web | `registro`, `admin_*` | Implementada pero deshabilitada | El acceso histórico cierra el registro y el servidor bloquea la administración heredada. La moderación social usa otro permiso. |
| Acceso heredado | Bot y comandos de cuenta | Dependiente de Telegram | Solo para el flujo heredado. Beta inicia sesión directamente por correo. |
| Inicio, módulos y equipo favorito | `home.js`, `fav`, preferencias locales | Operativa | Casos de navegación, apariencia y permisos personales cubiertos. Depende de la disponibilidad de las fuentes externas. |
| Marcadores públicos y autenticados, fechas y fichas | `/api/hoy`, `/api/deportes` | Operativa | La prueba móvil incluye estados de error recuperable y detalle. |
| Clasificaciones, noticias, calendario y archivo | `/api/deportes`, `/api/noticias`, `archivo` | Solo consulta | Fuente deportiva en vivo y archivo existente. Cuotas, licencia y disponibilidad condicionan cobertura. |
| Bitácora, Mis apuestas, Historial y estadísticas, Excel | `todas`, `movimientos`, exportación local | Solo consulta | Vista personal y exportación del historial existente. |
| Nuevo registro, resultado, edición, cashout y borrado | `registrar`, `cerrar`, `cashout`, `borrar` | Implementada pero deshabilitada | Las RPC heredadas siguen tras la barrera histórica. Edición segura y archivo requieren contratos propios. |
| Depósitos, retiros y anulación de movimientos | `mov_crear`, `mov_anular` | Implementada pero deshabilitada | Se pueden consultar movimientos. Las mutaciones necesitan capacidad por cuenta. |
| Seguimiento de señales, Comparador y Análisis de rendimiento | `senales`, `conviene`, `cotizar`, `votar`, `banca`, simuladores locales | Parcialmente operativa | Señales y cálculos locales disponibles. Cotización, votación y otras operaciones heredadas excluidas de la lista histórica. |
| Laboratorio, modelos, líneas y Modelo vs. mercado | `guru`, `archivo`, `analisis`, `lineas`, `lib/historico` | Solo consulta | Consultas y evaluación estadística conservadas. Las tareas de escritura siguen en Bitácora. |
| Melate y Progol | `/api/melate`, `/api/automatizacion` | Solo consulta | Lecturas verificadas en suite aislada. Los escritores operativos son los de V1. |
| Publicación permanente con enlace, foto y visibilidad | `nexo_fase5_publicaciones`, `/api/img` | Operativa | Pruebas de creación, acceso por sesión, edición y archivo. La activación protege fotos y publicaciones privadas. |
| Comentarios, respuestas y archivo | `nexo_fase5_comentarios` | Operativa | Sesiones ficticias y pruebas de acceso cruzado. |
| Relaciones, solicitudes, búsqueda, guardados, reportes y moderación | `nexo_fase5_social` | Operativa | RLS y permisos verificados en base aislada. Moderación restringida a cuentas autorizadas. |
| Alta de alias y privacidad | `social_perfil_guardar` | Parcialmente operativa | La restricción nativa impide normalizar mayúsculas. El conflicto de alias se comprueba de forma atómica al guardar. |
| Historias, muro heredado y reacciones | `nexo_v1_comunidad`, `publicar`, `reaccionar`, `bajar` | Parcialmente operativa | Lecturas autorizadas, historia propia en modo social. Mutaciones heredadas bloqueadas en Beta. |
| Quiniela, retos, práctica y opiniones | RPC de `web` | Implementada pero deshabilitada | Las rutas visuales existen. Sus operaciones autenticadas quedan fuera de la lista histórica. |
| Perfil, bio, avatar y portada | `nexo_fase5_personal`, `nexo_fase5_medios` | Operativa | Límites de imágenes y permisos específicos verificados. |
| Personalización y estilos históricos | `nexo_fase5_personal`, `nexo_fase7_experiencia`, `localStorage` | Operativa | Cuatro experiencias, persistencia local y sincronización comprobadas en Beta. |
| Bandeja, contador, marcado individual y masivo | `nexo_fase5_avisos`, `nexo_fase5_social` | Operativa | Conserva historial y lectura heredada. Prueba móvil del contador y el marcado. |
| Preferencias Push, dispositivos, prueba y resumen | `push_*`, `avisos_set`, `lib/push.js`, `sw.js` | Parcialmente operativa | Beta solo lee configuración y dispositivos heredados. Altas, bajas y cambios bloqueados. El resumen existente puede incluir cifras privadas. |
| PWA y shell sin conexión | `sw.js`, manifest, aviso de actualización | Operativa | Prueba de actualización y limpieza de caché en Chromium. Recepción Push e instalación física pendientes. |
| Accesos Hoy, Historial y herramientas en menú e Inicio | `navigation.js`, `data-v`, fragmentos | Redundante | Compartían destinos con la navegación primaria y usaban nombres distintos según la entrada. |
| Tienda, mascota, minijuegos y LoL | Vistas heredadas y RPC históricas | Obsoleta en la navegación Beta | Sin destinos en el enrutador Liquid. Código de V1 preservado. |
| Portabilidad completa y eliminación de cuenta | Sin contrato para el proyecto compartido | Pendiente de implementación | Separar contenido personal y datos deportivos compartidos antes de implementar. |

Operaciones secundarias agrupadas por responsabilidad, como seleccionar el modo de feed, buscar, paginar, editar, confirmar el archivo y salir de una ventana, quedan bajo su ventana de origen. La presencia en el código o en una pantalla no certifica acceso en Beta.
