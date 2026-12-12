# Pruebas de Fase 7

## Aplicación y permisos

- `npm ci` y `npm test` en `telegram/` comprueban autenticación, sesión, permisos, perfil, Comunidad, avisos, Personalización y PWA. Las pruebas de Liquid comprueban el alias, SHA y rama autorizados, los cambios inmediatos, la restauración, la persistencia, la sincronización y los niveles distintos en dos dispositivos.
- `python -m unittest laboratorio.test_evaluar` ejecuta las dos pruebas de evaluación del Laboratorio.
- PostgreSQL local comprueba el aislamiento entre cuentas ficticias, la validación de las preferencias, los permisos y el funcionamiento de publicaciones, comentarios, respuestas, seguidores, búsqueda, guardados, privacidad, bloqueo, reportes y moderación.
- En Supabase bot-apuestas se verificaron los permisos de RPC y el aislamiento de la tabla. Dos sesiones de la cuenta autorizada compartieron una preferencia de prueba dentro de una transacción que revirtió la escritura. Coincidieron los conteos y las huellas de las 94 tablas preexistentes.

## Capturas y accesibilidad

Playwright emuló 320, 390, 430, 768 y 1440 px para las cuatro experiencias en Inicio, Perfil, Comunidad, Menú, Deportes y Personalización. Las [120 capturas](capturas/fase7/experiencias/) usan datos ficticios. Las escenas pasaron la comprobación de errores JavaScript y desbordes horizontales. [Propuestas originales](capturas/fase6/propuestas/)

La revisión automatizada a 390 px de las cuatro experiencias terminó sin hallazgos en nombres accesibles, texto alternativo, foco, tamaños de controles y los pares semánticos de texto y fondo. Se revisaron las capturas de fotografía y controles superpuestos.

## Rendimiento

`tests/visual/rendimiento.mjs` mide inicio, desplazamiento, menú, navegación y cambio de experiencia. Las mediciones usan Chromium emulado, datos ficticios y caché deshabilitado. Los contadores de cristal visibles sirven para comparar niveles de desenfoque. La GPU y la frecuencia de actualización del Galaxy S25+ requieren medición con PWA instalada.

El shell medido con gzip de nivel 9 pasó de aproximadamente 263 a 269 KiB respecto a Fase 6. Se midió una corrida por experiencia y condición. Los tiempos de interfaz incluyen la espera del script hasta que el destino es visible y pasan dos cuadros de Chromium.

| Experiencia | Carga normal | Carga lenta, CPU 4× | Menú / Perfil / cambio, CPU 4× | Recálculo al desplazar, completo / ligero |
| --- | ---: | ---: | ---: | ---: |
| Liquid | 206 ms | 6 701 ms | 115 / 276 / 234 ms | 143 / 23 ms |
| Obsidian | 208 ms | 6 608 ms | 116 / 274 / 272 ms | 141 / 33 ms |
| Editorial | 191 ms | 6 569 ms | 120 / 274 / 203 ms | 127 / 31 ms |
| Atmosphere | 208 ms | 6 607 ms | 115 / 415 / 264 ms | 158 / 25 ms |

En Inicio hubo cinco elementos visibles con `backdrop-filter` en Completo y cero con Ligero. La corrida normal de Atmosphere no registró la primera pintura ni LCP. Las cifras entre ejecuciones de distintas fases dependen del navegador y de la carga de la máquina. En el Galaxy S25+ queda medir el coste de GPU al desplazar Comunidad, abrir menú y bandeja, cambiar experiencia y mostrar el teclado, con efectos Completo y Ligero.
