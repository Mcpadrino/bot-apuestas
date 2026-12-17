# Consolidación de Nexo para auditoría independiente

## Punto de partida del 16 de diciembre de 2026

GitHub y el alias permanente de Vercel coincidían en `4872073` (PR #16). Referencia local `respaldo/nexo-4872073`. Rama de revisión `nexo/consolidacion-integral`. El [informe original](https://github.com/Mcpadrino/bot-apuestas/tree/94801e1/docs/auditoria) evaluó `654a539`. Después se integraron #12 y #16. #11 queda congelado. El tag archivo/bitacora-v1 apunta a bf0b72f.

## Matriz de conservación previa

Complementa el inventario por ventana de [MATRIZ-FUNCIONAL](MATRIZ-FUNCIONAL.md). Las observaciones de esta sección prevalecen sobre las fichas históricas.

| Dominio y usuario | Datos y dependencia | Situación inicial y contrato que conservar | Comprobación |
|---|---|---|---|
| Acceso y bienvenida, propietario e invitados | Auth, cookie HttpOnly, RPC de identidad, perfil y preferencias | Una invitada activa, recuperación recibida en spam y acceso confirmado. El formulario puede reiniciarse cuando la pestaña recupera el foco | beta-private-auth, nexo.test, PGlite, prueba del propietario |
| Invitaciones, administración y roles | auth.users, sesiones propias, invitadores y concesiones por dominio | Alta restringida al buzón de prueba. La incorporación ordinaria necesita esquema social y control del piloto. Conservar suspensión y límites | migracion-v1-db y preview, rechazar acceso cruzado |
| Comunidad y fotos | Posts y comentarios privados, RPC foto, archivo y visibilidad | Propietario autorizado, cero posts, comentarios e historias en las tablas nuevas. img.js acoplado a la bandera de invitados | Contratos de imágenes y autorización SQL |
| Bitácora y Laboratorio | Registros e historial, Python, ESPN, Melate y Progol | Historial consultable, cero registros personales nuevos. Respetar estadísticas, exportación, cálculos y archivo | PostgreSQL aislado, CSV y unittest |
| Push y bandeja | Dispositivos, cola, VAPID, estados, preferencias y SW | Un dispositivo, cinco pruebas, dos HTTP 201, una fila sin terminar. Cero eventos adicionales. Conservar silencio, destino, pruebas y lecturas | push, migracion-v1-db, navegador y teléfono |
| Inicio, deportes, menú y apariencia | Rutas, datos públicos y módulos, temas locales y sincronizados | Mantener accesos y presets. Cuatro rutas históricas visibles tienen operaciones restringidas | Playwright, capturas, accesibilidad y rendimiento |
| PWA y API | Shell 21, caché de compartir, fotos y llamadas privadas | Preservar instalación, contenido compartido y actualización. Revisar caducidad y cambio de sesión | SW, desconexión y reconexión |
| Servicios y tareas | GitHub Actions, Supabase, Vercel, Telegram | 13 Cron activos y Progol original pausado. Conservar horarios y un solo escritor | Catálogo y simulación sin envíos |

Base reproducible con Node 24, npm ci, npm test (52 de 52), py -3.12 -m unittest laboratorio.test_evaluar (2 de 2). Auditoría de npm sin vulnerabilidades reportadas. Los escenarios visuales usan datos de prueba y Chrome local.

Orden de intervención: control de acceso y paridad con los PR abiertos, sesión y dispositivos, continuidad de eventos, resiliencia de la interfaz y mediciones. Las operaciones sensibles se ensayan en aislamiento.

## Dictamen y alcance de revisión

La rama de revisión está lista para inspección. Mantener cerrado el piloto. No se integró en Beta, no se cambió el registro público y no se concedieron permisos reales. La observación de Supabase se limitó a catálogo y agregados de bot-apuestas. No se ejecutaron copias de datos, migraciones, revocaciones, envíos ni cambios del programador. La cafetería queda fuera del alcance.

El [PR #17](https://github.com/Mcpadrino/bot-apuestas/pull/17) apunta a nexo/beta y permanece en borrador. [Preview de la rama](https://bot-apuestas-telegram-git-nexo-consolidacion-integral-ambarcake.vercel.app/). Para el primer despliegue revisado, [582dd2b](https://bot-apuestas-telegram-7gucoxmlv-ambarcake.vercel.app/) devolvió HTML y SW 200, shell 22, DENY y configuración con acceso privado deshabilitado. Es intencional. No copiar claves de Beta al Preview. La revisión interna se puede reproducir en local con los escenarios de Playwright. Una revisión de código posterior a esa primera publicación añade pruebas de pestañas y confirmaciones parciales. El SHA final se consulta en la cabecera del PR y debe coincidir con el de Vercel.

### Cambios y evidencia por dominio

| Área | Resultado después del cambio | Evidencia y límite |
|---|---|---|
| Auth | Al perder la red durante un retorno se puede reintentar la consulta de configuración. El enlace se limpia inmediatamente y el código se mantiene solo en memoria. Cierre local del cliente Auth aun si falla el enlace SQL. | `telegram/app/beta-access.js`, `lib/beta-auth.js` y prueba de recuperación tras 503. Cerrar la pestaña pierde el código. No se usaron tokens reales. |
| Sesiones | Las lecturas duplicadas se comparten solo dentro de la sesión. Cambio de generación al salir, descarte de respuestas tardías y recarga de pestañas al cambiar el almacenamiento compartido. Un HTML 200 ya no confirma una escritura. | `api.js`, `session.js`, `main.js`, `tests/continuidad.test.js`. El marcador de sesión con cookie permanece compatible. Falta retirar el modo de token antiguo de V1 después de migrar sus consumidores. |
| Bienvenida y administración | Recuperar el foco no reinicia el formulario. Se preservan el nombre, equipo y experiencia opcionales, reintento y acceso sin equipo. Diálogos con márgenes y desplazamiento internos, invitaciones largas divididas. | `invitados.js`, `liquid.css`, `tests/nexo.test.js`. Operaciones de invitador, estado, suspensión, revocación y auditoría sujetas a permiso. El administrador no puede otorgarse permisos desde el cliente. |
| Identidad | Ensayo aditivo basado en auth.users.id. Rechaza ambigüedad, falta de confirmación o suspensión al dar de alta. Serializa el control de cupo. Conserva las banderas y el vínculo histórico. | `supabase/consolidacion/20261217010320_nexo_consolidacion_piloto.sql` y `catalogo-roles.sql`. Catálogo de miembro, tres ajustes implícitos, privilegios elevados fuera del alta automática. El catálogo de roles aún no sustituye todos los permisos ni las sesiones activas. |
| Comunidad y fotos | La API de lectura ya no exige habilitar invitados para el titular histórico. Conserva autorización y privacidad de cada publicación. | PR #13, `telegram/api/img.js`, pruebas de acceso y denegación. Falta desplegar el contrato social de adjuntos en Beta. Ver [dependencia](consolidacion/FOTOS-ESQUEMA-SOCIAL.md). |
| Bitácora, Laboratorio y deportes | Se mantienen datos y algoritmos, archivos, Melate, Progol, filtros, exportación, historial, estadísticas y favoritos. Se evita repetir la consulta histórica de movimientos cuando ya se identificó a un invitado. | PGlite, recorrido móvil, CSV y unittest. Sin actividad nueva de diario o publicaciones en los agregados inspeccionados. No equivalen a un piloto real. |
| Menú y personalización | La transición excluye accesos a cuatro operaciones sin autorización. Enlaces antiguos muestran un aviso y llevan a Inicio o Comunidad. Se conservan rutas, preferencias, favoritos y versiones históricas. Se filtran favoritos incompatibles con el perfil y se evitan IDs clonados. | `main.js`, `styles/nexo.css` y contratos de navegación. Cuatro experiencias y presets conservados. No se propone eliminar las herramientas de investigación. |
| PWA | Shell 22, caché estática, aviso de desconexión, reconexión sin reenvío de escrituras, controles de compartir limitados al origen de Nexo. Se publican los metadatos después de las imágenes. | `sw.js` y prueba de actualización preservando caché ajena. Se rechaza contenido compartido de más de cinco minutos al consumirlo y se limpia al salir o reemplazarlo. No hay barrido periódico de cargas abandonadas. |
| Interfaz | Se corrigió una colisión de la clase sticky del compositor con formularios largos. Notificaciones, Bitácora y perfil siguen el flujo del documento. Se restauró el color de contraste del botón principal en grupos de botones. | La captura a 320 px reveló que el formulario tapaba el estado del dispositivo. Se añadió una prueba geométrica en `tests/visual/capturas.mjs` y otra al activar un dispositivo. |
| Automatizaciones | Se puede calcular una propuesta de resultado sin ejecutar la entrega al bot ni modificar el registro. No se creó otro escritor. | `resultados.py`, `laboratorio/test_resultados.py` con entradas controladas. Falta validar transporte, acceso y una escritura idempotente sobre copia restaurada. |

## Notificaciones y continuidad

La bandeja mantiene leídos, marcado global, historial y contador. El envío Push es independiente y depende del permiso del sistema, registro, preferencias, asociación y vigencia del dispositivo. Un mensaje en bandeja puede no producir una alerta. No se incluyeron textos privados ni cifras en los mensajes nuevos.

- Observación real durante la revisión. Un dispositivo, cinco pruebas, dos con HTTP 201, dos terminadas sin código histórico y una sin cierre. La última categoría corresponde a un registro con más de 24 horas, anterior a la activación actual del dispositivo. El trabajador lo excluye. [Consulta agregada de diagnóstico](../supabase/consolidacion/estado-push.sql). Se conservó el registro y no se reenvió.
- En la ventana observada el Cron de Push registró 1 440 ejecuciones correctas. El propietario había confirmado una recepción física en su Galaxy S25+. No se puede asignar esa confirmación a un ID determinado. No se observó actividad de productores adicionales que demuestre entrega de un evento real.
- `telegram/lib/push-nexo.js` procesa en grupos de cinco. Una confirmación fallida no abandona los grupos siguientes. La tarea informa fallo parcial. La clave única y la reserva SQL limitan duplicaciones. Sigue existiendo una ventana de reintento si el proveedor acepta y se pierde la confirmación antes de persistirla.
- Al salir se intenta la baja del dispositivo de ese titular antes de revocar las sesiones. No se bloquea la salida por un fallo de Push. El usuario puede comprobar otros dispositivos en Notificaciones. La aplicación oculta pruebas sin permiso, explica bloqueos, escucha cambios y permite registrar de nuevo con intervención explícita. No se reautoriza silenciosamente un dispositivo revocado. Las cuentas invitadas sociales procesan el destino al abrir desde cero.
- La prueba SQL genera un comentario de otra cuenta, reclama una sola entrega, confirma caducidad, prueba programación y HTTP del proveedor en aislamiento, noticias y resultados por identificador. El navegador prueba activación, preferencias, diagnóstico, baja y permiso bloqueado. El SW se ensaya con fallo de presentación y apertura de destino externo rechazada. Las pruebas de proveedor son emulaciones.
- En [Web Push](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) la ejecución en segundo plano requiere soporte y permiso del navegador. En Android y escritorio validar permiso del sistema y del sitio, restricciones de batería y red, con ventana abierta, en segundo plano y cerrada. Cerrar la ventana y forzar la detención del navegador son escenarios distintos. [iOS y iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) requieren la instalación en Inicio y una acción del usuario. [El evento de renovación](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/pushsubscriptionchange_event) tiene soporte desigual. Usar también el diagnóstico al volver. No se comprobó recepción física nueva en esta rama.

## Seguridad, simplificación y riesgos que bloquean el piloto

Ver la [matriz de 33 hallazgos](consolidacion/ESTADO-DE-AUDITORIA.md) y el [plan de rotación](consolidacion/SEGURIDAD-Y-ROTACION.md). La recuperación y acceso de una cuenta existente tienen confirmación del propietario. Esa evidencia acota AUD-01, 02, 04 y 25. La clasificación como spam y las otras altas siguen pendientes. AUD-06, 08, 09, 11, 15, 16, 18, 22, 23 y 31 avanzan en la rama. Ninguno se cierra en producción por un resultado local.

1. Los permisos de 17 funciones SECURITY DEFINER y de 27 tablas públicas siguen siendo demasiado amplios. [Ensayo local](../supabase/consolidacion/ensayo-accesos-heredados.sql) con inventario explícito, transacción de reversión obligatoria y prueba negativa si se pierde el servicio. Valida ejecución de funciones y TRUNCATE, TRIGGER y REFERENCES. No cubre todas las lecturas de columnas ni demuestra ausencia de consumidores. No aplicar el ensayo en el servicio. En seis tablas privadas observadas sin RLS (enlaces, secretos, sesiones, esperas, avisos e invitaciones) no se encontró SELECT para anon. Mantener su esquema privado. Revisar grants, herencia, propietario y consumidores sobre restauración.
2. Auth mantiene registro restringido. La limitación adicional de `telegram/lib/auth-limits.js` es por instancia, con ventanas de diez minutos, tope global por origen y presupuesto por operación y correo, claves resumidas y memoria acotada. Requiere cabecera del proveedor. No sustituye los límites de Auth. CSP acota marcos, objetos y base, sin prometer eliminación del riesgo XSS. Revisar sumideros HTML heredados, almacenamiento de sesiones antiguas y CSP de scripts antes de retirar banderas.
3. No se comprobó una restauración nueva ni se rotaron credenciales. Retirar secretos previamente compartidos por proveedor con inventario de consumidores, prueba de credencial alternativa, conmutación, revocación y confirmación. Evitar copiar secretos a una rama experimental. Las guardas por dominio, SHA y respaldo permanecen.
4. GitHub Actions y Vercel se conservan. El Alias Beta sigue asociado a la referencia previa. Un proyecto adicional no soluciona las credenciales del bot ni la autorización SQL. La ruta de administración actual controla invitaciones y acciones de usuarios según rol. Recomendación para una revisión posterior, exponer solo estado agregado de servicios con control de administrador cuando haya telemetría de entrega suficiente.

## Dependencias que se propone retirar

El [inventario](consolidacion/INVENTARIO-DEPENDENCIAS.md) y el [plan por tarea](PLAN-CORTE-AUTOMATIZACIONES.md) conservan las definiciones históricas. Recuento actual de 14 definiciones en Supabase, 13 activas. No se cambia la frecuencia ni se habilitan escritores paralelos.

| Grupo | Decisión y condición |
|---|---|
| Melate, nexo-progol-operativo, nexo-fase8-push | Conservar. Independientes del transporte Telegram. Mantener pausado el escritor antiguo de Progol. |
| resultados-15min y resultados-madrugada | Se separó el cálculo en Python. Lecturas, confirmación y transporte siguen pendientes. Comparar por evento, estado, descarte y corrección. |
| alertas-manana y alertas-tarde, guru-manana y guru-tarde, guru-excel | Conservar modelos, instantáneas y exportación. Desacoplar autenticación y envío por trabajo, con doble lectura y un escritor. |
| resumen-lunes, resumen-push y respaldo-mes | Reemplazar el disparador Telegram y revisar las cifras que genera el resumen heredado en `lib/push.js`. Mantener los detalles privados en la app. Ensayar recuperación del respaldo privado antes de sustituir su transporte. |
| V1, sesiones antiguas, RPC y pantallas huérfanas | Mantener archivo y datos. Retirar servicios solo con paridad, revisión de tráfico y autorización. Preservar historial y preferencias. Tienda, minijuegos, mascota y LoL continúan fuera de la navegación principal. |

En las últimas 24 horas consultadas el programador mostró 4 ejecuciones de Progol, 80 y 4 en las franjas de resultados, 24 de Melate y 24 de resumen Push. Las tareas semanales y mensuales necesitan otra ventana. Comprobar respuesta de la aplicación y efecto persistente por ciclo. Una ejecución de Cron correcta no prueba cada etapa posterior.

## Evidencia reproducible

- Antes, 52 pruebas web y 2 del Laboratorio. Después, 57 web aprobadas, cero omitidas, y 3 Python aprobadas. Desde telegram ejecutar `npm ci`, `npx playwright install chromium` si falta Chromium y `npm test`. En la raíz ejecutar `python -m unittest laboratorio.test_evaluar laboratorio.test_resultados` con requests de requirements.txt. En esta máquina se usó un entorno temporal de Python 3.12. [CI inicial sobre 582dd2b](https://github.com/Mcpadrino/bot-apuestas/actions/runs/49949511196) correcta. Consultar la comprobación del último commit en el PR.
- PGlite ejecuta las funciones de PostgreSQL con identidades de prueba, otras tres altas invitadas, denegación de moderación, suspensión y reversión. No incluye el servicio de correo. Docker no estaba disponible para [Mailpit](../supabase/auth/PRUEBAS-LOCALES.md). El envío SMTP nuevo, consumo real de enlaces y tres altas completas requieren otro ensayo autorizado.
- En telegram correr `node tests/visual/accesibilidad.mjs --experiencia=liquid --estricto` y repetir con obsidian, nexo-editorial y atmosphere. Doce vistas por experiencia, sin hallazgos del script de nombres, objetivos y foco. No constituye certificación de accesibilidad.
- `node tests/visual/capturas.mjs salida --formato=jpg --estricto --anchos=320,390,430,768,1440 --experiencia=liquid --solo=cmp-inicio,cmp-perfil,cmp-comunidad,cmp-menu,cmp-deportes,cmp-personalizacion,avisos,configuracion,beta-push`. Repetir por experiencia. El primer ensayo con la palabra editorial detectó discrepancia de ID. Se repitió con nexo-editorial. 160 combinaciones de ocho escenas sin desbordes ni excepciones, otras 20 del centro Push repetidas tras corregir posición y contraste. Ejecución adicional de las 65 escenas a 390 px con datos sintéticos, sin errores de página ni desbordes. Se inspeccionó una muestra visual, no cada píxel.
- Muestras del centro Push de 320 px con datos de prueba. [Liquid](capturas/consolidacion/liquid-320.jpg) · [Obsidian](capturas/consolidacion/obsidian-320.jpg) · [Nexo Editorial](capturas/consolidacion/nexo-editorial-320.jpg) · [Atmosphere](capturas/consolidacion/atmosphere-320.jpg).

### Rendimiento observado

Chrome local sin interfaz, servidor de pruebas, dos repeticiones por escenario mediante `node tests/visual/rendimiento.mjs --etiqueta=despues --repeticiones=2`. Comparación entre el punto de partida y la aplicación web de 582dd2b. Los cambios posteriores afectan pruebas, documentación y ejecución en servidor.

| Medida | Inicial | Revisión |
|---|---:|---:|
| Carga normal, ms | 428 | 301 |
| Primer contenido en red normal, ms | 1920 | 92 |
| Carga lenta con CPU 4×, ms | 7651 | 7112 |
| Primer contenido en red lenta, ms | 3268 | 3204 |
| CSS / JS / HTML observados, KiB | 280,4 / 631,1 / 127,9 | 281,9 / 628,1 / 128,2 |
| DOM y capas con cristal | 2874 y 5 | 2876 y 5 |
| Desplazamiento CPU 4×, p95 y estilos, ms | 14,1 y 157,5 | 13,8 y 126,3 |
| Ligero CPU 4×, p95 y estilos, ms | 7,2 y 43,3 | 7,2 y 26,8 |

El escenario lento midió 151 ms de menú, 287 ms de navegación y 450 ms de cambio visual. Las diferencias de primer contenido y bytes observados son sensibles a la carga concurrente y al momento de la muestra. Dos repeticiones no bastan para atribuir una aceleración. Falta medir red móvil, memoria, temperatura, uso prolongado, teclado real y ahorro de batería en Samsung. No se infieren FPS físicos.

## Historial, aprobación y vuelta atrás

- 0e76366 guarda la matriz anterior a las modificaciones. f1314ea, 3febbe3, c5f37a1, 071bca5 y 37f7e83 incorporan revisiones de #13 a #15 sin fusionar los PR originales. Evitar incorporar dos veces sus cambios.
- 1e1ebda prepara identidad y límites. b5aeb18 ensaya permisos. 24aaaf4 comprueba cálculo independiente. 7a5df45 comprueba cola y baja. 5e0db43 y 582dd2b coordinan cliente y shell. 4d8a190 prueba la salida en dos pestañas y el fallo de confirmación parcial.
- Hoy basta descartar el Preview y cerrar el borrador para volver al estado estable. Si más adelante se autoriza publicar, probar una restauración actualizada, cotejar catálogo, preparar esquema social anterior a la consolidación y verificar mínimo privilegio. Aplicar solo los archivos expresamente aprobados y ensayar tres altas completas. Evitar un db push general. Mantener el registro cerrado.
- En caso de fallo posterior, cerrar el alta, mantener una única versión autorizada del servidor, volver al commit de Beta conocido mediante el procedimiento de SHA y comprobar el alias. Para una PWA ya actualizada usar una versión de shell superior con los recursos revertidos. En una copia con el esquema social y el nuevo disparador, [revertir-alta-miembro.sql](../supabase/consolidacion/revertir-alta-miembro.sql) restaura el disparador anterior. No borra cuentas ni elimina permisos concedidos. Revisarlos aparte. La simulación de mínimos privilegios termina en rollback. No hay corte de Cron que deshacer.

## Validación agrupada del propietario

**Ahora** revisar el PR, las capturas y la pantalla pública del Preview. No introducir credenciales reales en la rama de prueba. Mantener el piloto cerrado hasta aprobar el cambio y verificar dependencias.

**En una sola ronda posterior en el entorno autorizado**

1. Samsung. Desde un enlace nuevo del correo comprobar acceso, volver a mitad de la bienvenida desde otra aplicación, omitir equipo y experiencia, guardar, cerrar y abrir. Comprobar Inicio y Perfil. Alternar experiencias y comprobar que el teclado no tape Guardar.
2. PC y Samsung. Usar dos cuentas de prueba autorizadas. Crear una publicación privada con una foto de prueba, comprobar visibilidad, seguimiento y bloqueo. Comentar una publicación permitida. Confirmar aislamiento de registros, administración, historial y preferencias. Salir con dos pestañas abiertas y entrar con otra cuenta.
3. Samsung. Revisar permiso, zona horaria y diagnóstico. Probar un aviso inmediato y otro a 30 segundos con la PWA cerrada. Abrir desde el aviso, cotejar destino y contador. Repetir con un comentario de la otra cuenta, con silencio y tras la baja. Registrar solo hora y estado, sin compartir claves ni enlaces de correo.
4. PC. Verificar invitación individual, caducidad y revocación con otro buzón controlado. No invitar al público. Si algo falla conservar el estado del alta y diagnosticar antes de repetirla.
