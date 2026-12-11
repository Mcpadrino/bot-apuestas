# Pruebas de Fase 4

Desde `telegram/` ejecutar `npm ci`, `npm audit --omit=dev` y `npm test`. Desde la raíz ejecutar `python -m unittest laboratorio.test_evaluar`. Para una máquina sin Chrome disponible, instalar el navegador de Playwright o configurar `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.

| Suite | Comprobación |
| --- | --- |
| `tests/beta-db.test.js` | Los dos SQL se aplican a PostgreSQL/PGlite vacío. Se verifica RLS, ACL, bucket privado, ausencia del cron histórico, consumo de invitación, expiración de historias sin borrar contenido, revocación y seed ficticio. |
| `tests/beta-auth.test.js` | Backend HTTP con el SDK real y el proveedor Auth simulado. Correo, recuperación y cambio, cookie, CSRF, bloqueo de la referencia V1, imágenes con sesión y revocación. |
| `tests/nexo.test.js` | Chrome móvil y escritorio con fixtures de terceros. Acceso, invitación, comunidad, historias, perfil, registro, estadísticas, personalización, bandeja, Melate, Progol y tratamiento de errores. Se ofrece y acepta una actualización real de SW, se conserva una caché ajena, se abre el shell sin conexión y se comprueba que API no entra en caché. |
| `tests/visual/capturas.mjs` | 41 escenas a 320, 390, 430, 768 y 1440 px. Se detectan desbordamientos y errores de página en los mismos flujos de Claude. |
| `tests/visual/accesibilidad.mjs` | Nombres accesibles, alt, tamaño táctil y foco visible en las pantallas principales. |
| `laboratorio.test_evaluar` | Métricas comparables y rechazo de fechas o pronósticos duplicados. |

A falta de un Supabase de beta aprovisionado, quedan por verificar despliegue SQL remoto, emails de Auth reales, Web Push en Android, escritorio e iOS instalado, y un concurso real guardado en el archivo de Progol de beta. Comentarios, seguidores, bloqueos y moderación avanzada aún no forman parte de la implementación.
## Resultados locales

Se verificaron 205 capturas en cinco anchos y la revisión automatizada de accesibilidad no informó hallazgos. Se añadió una prueba PNG para asegurar el contrato de la tarjeta con el motor de render actualizado. La comprobación de dependencias de producción no informó vulnerabilidades conocidas.
