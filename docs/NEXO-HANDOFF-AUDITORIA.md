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
