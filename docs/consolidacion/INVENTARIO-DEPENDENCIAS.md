# Inventario de dependencias

Base revisada `nexo/beta@654a539`. Auditoría de origen [94801e1](https://github.com/Mcpadrino/bot-apuestas/tree/94801e1/docs/auditoria). Los recuentos recientes confirman 108 filas en apuestas históricas, 14 definiciones Cron, 13 activas y solo `progol` histórica pausada. El catálogo de permisos confirma 17 funciones públicas `SECURITY DEFINER` ejecutables por `anon` y 27 tablas públicas con concesiones amplias a ese rol.

| Componente | Consumidor actual | Decisión |
| --- | --- | --- |
| Auth en Supabase, perfiles, historial y vínculo V1 | Beta y propietario | Conservar UUID de Auth. Migrar estado, perfil y capacidades a una sola cuenta. Mantener correspondencia con titular V1. |
| `public.usuarios`, apuestas, archivo, pronósticos y resultados | Nexo, scripts y bot | Migrar lecturas y titularidad. Preservar registros, identificadores y resultados matemáticos. No borrar durante el corte. |
| `nexo_v1_sesiones`, `nexo_beta_sesiones` y sesiones web V1 | Beta y web antigua | Sustituir por un emisor. Retirar tras vencer sesiones antiguas y comprobar reversión. |
| `telegram/api/web.js`, `lib/mas.js`, `lib/push.js`, `api/img.js`, `api/melate.js` | RPC históricas consumidas desde backend | Inventariar operación por operación antes de revocar. Separar acceso de Nexo y transferir escritores o lecturas. |
| `telegram/api/telegram.js` y workflows Python | Cron y acciones históricas | Sustituir su transporte por trabajo, no por algoritmo. Archivar código original. |
| `BOT_CLAVE`, clave Supabase de servicio, credenciales Telegram, GitHub y VAPID | Vercel, GitHub, Vault o esquema privado según consumidor | Identificar nombre y alcance sin leer valores. Migrar a credenciales dedicadas y planificar rotación por consumidor con reversión. |
| ESPN, Lotería Nacional, Pinnacle y fuentes ya integradas | Marcadores, Melate, Progol y modelos | Conservar fuentes, horarios y cómputo. Documentar la licencia y limites por proveedor antes de abrir el producto. |
| Fotos en `nexo_fase5_medios` y adjuntos sociales | Perfil y Comunidad | Conservar y migrar a Storage privado tras validar permisos y copia. |
| Mascota, tienda, minijuegos, LoL y vistas redundantes | Código, CSS y datos históricos | Archivar y retirar del paquete activo después de comprobar rutas y consumidores. |
| Liquid, Obsidian, Nexo Editorial, Atmosphere, presets y preferencias | Usuarios de Nexo | Conservar y comprobar con las pruebas de apariencia. |

## Las catorce tareas

| Definiciones | Estado | Resolución antes de apagar V1 |
| --- | --- | --- |
| `alertas-manana`, `alertas-tarde` | Activas, escaneo y entrega Telegram | Conservar cálculo. Sustituir entrega y comprobar deduplicación entre franjas. |
| `guru-manana`, `guru-tarde`, `guru-excel` | Activas, autenticación y entrega heredadas | Separar publicación, lectura y entrega. Verificar archivo, calibraciones, evaluación y Excel. |
| `resultados-15min`, `resultados-madrugada` | Activas, un escritor en dos franjas | Primer candidato a sustituir. Cotejar eventos y liquidaciones por ID, repetición y correcciones. |
| `resumen-lunes`, `resumen-push` | Activas, transporte o ruta Telegram | Sustituir entrega y conservar privacidad del contenido. |
| `respaldo-mes` | Activa, entrega Telegram | Reemplazar entrega tras verificar archivo y restauración. La alternativa local está en el PR #11 congelado. |
| `melate-registro` | Activa y sin bot, apunta al dominio antiguo | Conservar lógica y clave de sorteo. Cambiar destino antes de retirar el despliegue. |
| `progol` | Pausada | Conservar como referencia y reversión mientras dure el corte. |
| `nexo-progol-operativo`, `nexo-fase8-push` | Activas e independientes de Telegram | Conservar. Verificar el destino y el último resultado real al cambiar el despliegue. |

Basado en el catálogo y el [inventario de cortes previos](../PLAN-CORTE-AUTOMATIZACIONES.md). El éxito de pg_cron no prueba la respuesta HTTP ni la escritura. Antes de cada sustitución deben verse el resultado del trabajador y su efecto en la base.

En resultados, la función `propuestas` separa el cálculo de los envíos y cambios de estado. Se contrastó con el escritor de Beta en modo de prueba y con destinos simulados, incluyendo propuesta repetida y pago anticipado. El siguiente paso es pasar entradas de un origen autenticado de Nexo y cotejar los cambios por evento en una base restaurada antes de tocar los dos Cron.

## Límite de revocación

Las RPC a inventariar por consumidor son `web`, `admin`, `bot`, `comunidad`, `mas`, `guru`, `jugar`, `melate`, `notif`, `opinion`, `perfiles`, `resultados`, `senal`, `terminos`, `torneo`, `extras` y `conviene`. Para cada firma, registrar el rol de la cabecera REST, la operación interna y el origen: Beta, producción, workflow o Cron. Verificar en el ensayo el acceso desde el servidor dedicado, la denegación desde anon y el acceso a datos del titular. Un resultado correcto en Beta por sí solo no valida resultados, Melate ni los jobs del bot. Las revocaciones quedan pendientes de esas pruebas y autorización.
