# Handoff para revisión de Codex · Nexo fase 3 (diseño)

- Rama: `nexo/fase3-diseno`, creada desde `nexo/fase2-arquitectura` (`0d322a0`).
- No se tocó `main`, `v2-bitacora-social` ni la rama de Codex. No se fusionó nada.
- No hubo despliegue a producción. Las Previews de Vercel las crea la integración Git del proyecto `bot-apuestas-telegram` al subir la rama.
- V1 (Bitácora) no se modificó: no hay cambios en `laboratorio/`, en la base de datos ni en `monta.html`.

## 1. Commits

| Commit | Qué hace |
| --- | --- |
| `7a22328` test(visual) | Banco de capturas con servidor de fixtures aislado (sin red ni base de datos) |
| `0c18584` feat(marca) | Isotipo, wordmark, íconos PWA, favicon, insignia, imagen OG, íconos de notificación y tarjeta para compartir |
| `91a1c32` | Tokens, tipografía propia (Archivo + Barlow Condensed), manifiesto con íconos enmascarables, precarga en el SW |
| `0a7d899` | Cabecera, navegación (inferior, tableta y riel de escritorio), Inicio editorial y Comunidad |
| `6bd93ca` | Fixture: foto de prueba JPEG |
| `72f79de` | Fixture: ficha de partido con la forma real de `lib/espn.js` |
| `d72cf6f` | Acceso, Perfil, Laboratorio, Bitácora, Personalización, menú lateral y sustitución de emojis-ícono |
| (siguientes) | Contraste de tokens (`--faint`, `--live` en claro), menú completo también en escritorio, revisión de accesibilidad automatizada, documentación y capturas comparativas |

## 2. Archivos modificados

| Archivo | Cambio |
| --- | --- |
| `telegram/styles/tokens.css` | Reescrito: paleta Nexo, escala tipográfica, espacio, radios, movimiento y modo claro/oscuro. Los nombres históricos se conservan |
| `telegram/styles/nexo.css` | **Nuevo**: shell, componentes y pantallas. Carga después de `global.css` |
| `telegram/styles/global.css` | Se quitó el bloque “V2: identidad editorial” (sus reglas vigentes pasaron a `nexo.css`, incluida la que oculta Minijuegos y LoL) y la cabecera vieja de intensidad “mucho” |
| `telegram/index.html` | Sprite de íconos, cabecera `.nx-top`, `#v2-nav` reconstruido, acceso, Inicio, Comunidad, Perfil y Laboratorio. Se quitaron los emojis iniciales de títulos, pestañas y menú |
| `telegram/app/main.js` | `pintarShell()` (sección actual e indicador de navegación); Inicio (`TARJETAS` con `laboratorio`, `RENDER_INI`, `fichaMarcador`, `estadoNexo`); feed; historias; perfil; presets; ficha |
| `telegram/app/theme.js` | `accessibleAccent` valida contra los fondos de Nexo **y** los de V1/V2 (superconjunto) |
| `telegram/sw.js` | `BASICOS` suma `nexo.css`, `favicon.svg` y dos fuentes. **El nombre de la caché sigue siendo `nexo-shell-01`** |
| `telegram/manifest.webmanifest` | Colores `#0B1220` e íconos `any` y `maskable` por separado |
| `telegram/api/tarjeta.js` | Imagen de “Compartir mi semana” con la paleta y la marca Nexo. Solo cambia el dibujo; los datos y permisos son los mismos |
| Íconos y marca | `favicon.svg`, `icon-*.png`, `apple-touch-icon.png`, `badge-96.png`, `iconos/*.png` (mismos nombres), `brand/*` |
| `telegram/fonts/*` | Archivo variable y Barlow Condensed (OFL); `LEEME.txt` actualizado |
| `telegram/tests/visual/*` | **Nuevo**: `fixture-server.mjs`, `capturas.mjs`, `foto-prueba.jpg` |
| `docs/NEXO-DESIGN-SYSTEM.md` | **Nuevo**: sistema de diseño |
| `docs/DESIGN-TOKENS.md` | Referencia a los tokens nuevos |

## 3. Decisiones creativas

1. **Portada deportiva, no feed de tarjetas.** El Inicio combina una franja de marcadores, una portada de noticias (nota principal y breves numeradas), la banda de color del equipo, una lista conversacional y un plano técnico para el Laboratorio.
2. **Isotipo y wordmark compartidos.** La N es el símbolo. La inclinación de 10° se repite en placas, franjas y diagonales.
3. **Tinta y menta con mesura.** El menta se reserva para la acción, el destino activo y lo no visto. En vivo es naranja, información y Laboratorio son azul, y la pérdida es rojo. Siempre van con texto.
4. **Portadas de datos como marcador de estadio** (Bitácora, ficha de partido, modelos): tinta con retícula y barra de color por tipo. Se quitaron los degradados verde y violeta de aire de casino.
5. **Historias** con aro de acento sin degradado. Dejan de aparecer en todas las pantallas: viven en Inicio y Comunidad, y en el resto se anuncian con un punto en Comunidad. La barra global sigue disponible al jalar hacia abajo o con la rueda.
6. **Escritorio propio**: riel lateral con 5 destinos y “Explorar”. El Inicio usa una retícula de 12 columnas y Comunidad una columna de lectura de 680 px.
7. **Emojis**: fuera como iconografía. Se quedan las reacciones (son datos de la base) y lo que escriben las personas.

## 4. Contratos conservados (`HANDOFF-CLAUDE.md`)

- IDs del DOM usados por `main.js` y las pruebas: todos siguen presentes. Se agregaron `p-ver-link`, `ini-dia`, `pf-tj-*` y `fc-*` ya existía.
- Atributos `data-*`: `data-v2`, `data-v`, `data-k`, `data-hz`, `data-estilo`, `data-r`, `data-momio`, etc. Mismos nombres y valores.
- Rutas hash y alias (`navigation.js`) sin cambios. `#v2-nav` sigue teniendo exactamente 5 `button[data-v2]`.
- API: no se cambió ninguna operación, parámetro ni forma de respuesta. No hay tablas ni RPC nuevas o renombradas.
- Fotos: siguen pasando por `showPostImage`/`postImage` con `Authorization`. **No hay tokens en las URL de imágenes.**
- Texto de personas: siempre con `textContent`/`el()`; no se agregó `innerHTML` con datos de usuario.
- Controles de cantidades privadas, cierre de diálogos, permisos de administrador, `/compartir`, orden guardado de tarjetas y preferencias visuales: sin cambios de lógica.
- Protección de Preview: no se tocó. Las capturas usan fixtures locales, con nombres de clubes y personas ficticios identificados como “de prueba”.

## 5. Funciones verificadas

Con `npm test` (Playwright, 4/4) y el banco de capturas:

- Acceso: credenciales incorrectas, entrada, marcadores sin cuenta y error recuperable; registro por invitación.
- Inicio: marcadores, noticias, actividad, módulo opcional oculto por defecto, edición (subir, bajar, ocultar) y estados vacío y caído.
- Comunidad: publicar texto, foto por blob con Authorization, perfil desde el avatar, reacciones y bajar publicación.
- Historias: ver, cerrar y subir.
- Perfil propio y público, Personalización (estilo Estadio fuerza oscuro y “Guardado en tu cuenta”), avisos y bandeja.
- Bitácora: registrar una perdida y totales; estadísticas; Laboratorio con Melate #4001 y Progol.
- Service Worker, manifiesto, caché sin `/api/`, cerrar sesión borra el token. Sin errores de página.
- `python -m unittest laboratorio.test_evaluar`: OK, 2 pruebas (algoritmos sin tocar).
- `tests/visual/capturas.mjs`: 41 escenas × 5 anchos (320, 390, 430, 768 y 1440) = 205 capturas sin errores de página ni desbordes horizontales. Incluye: fuente de deportes caída, sin partidos ni publicaciones, feed largo, historia, foto no disponible, edición del Inicio, equipo favorito y los estilos Nexo claro y oscuro, Libreta, Estadio, Estampas, Editorial, Minimal, Neón, Mi equipo y fondo degradado.
- `tests/visual/accesibilidad.mjs` (nuevo): en 11 pantallas busca controles sin nombre accesible, imágenes sin `alt`, objetivos táctiles menores de 32 px y foco por teclado sin marca visible. Resultado: sin hallazgos (se corrigió el control deslizante `#av-prob`, que no tenía nombre).
- Contraste de tokens medido. `--faint` y `--live` en claro se oscurecieron para llegar a 4.5:1.

No verificado en un dispositivo real: permisos push concedidos o denegados (la prueba 2 cubre el flujo con permisos simulados), sin conexión real y gestos táctiles en iOS.

## 6. Pendiente de backend (no se simuló nada)

Comunidad **no** muestra botones de: seguir o seguidores, comentarios, guardados, búsqueda de personas, bloquear ni reportar. No existen en la API y poner botones falsos violaría el brief. Para hacerlo falta:

| Función | Necesita |
| --- | --- |
| Comentarios | tabla y RPC de comentarios con expiración igual a la publicación y moderación |
| Seguir | relación seguidor/seguido y un feed filtrado |
| Guardados | tabla por persona |
| Reportar y bloquear | tabla de reportes, lista de bloqueos y filtro en `feed` |
| Búsqueda | índice de usuarios con privacidad |
| Recuperar contraseña sin Telegram | flujo con correo verificado (hoy solo existe la vía Telegram o el administrador) |
| Preview con datos | backend aislado (`NEXO_ISOLATED_PREVIEW` con credenciales propias), como pide `SEGURIDAD.md` |

## 7. Qué debe revisar Codex

1. `index.html`: confirmar que ningún flujo depende de un emoji en el texto de un botón (se quitaron los emojis iniciales de unos 170 nodos estáticos, entre ellos `data-r="" → "En juego"`). Lo dinámico de `main.js` se tocó solo en Inicio, feed, historias, perfil, ficha y presets.
2. `hzActualizarGlobal`: la barra global ya no se abre sola con historias nuevas. Hay que confirmar que el aviso con punto en Comunidad y la notificación push bastan.
3. `PRESETS`: se quitó la propiedad `bg` (no se usaba fuera de la galería) y se agregaron `editorial` y `minimal`. Un tema guardado con `preset: "editorial"` en una versión anterior caería en “propio” (no existe, así que no hay riesgo).
4. `nexo.css` usa `:has()` en dos lugares no críticos (enlace del composer y foco de notas). Navegadores sin soporte muestran el campo de enlace solo con el botón.
5. En escritorio el botón de menú sigue visible junto al riel, porque Quiniela, Retos, Opiniones y Administrador solo están en el menú.
6. `.wrap` ya no crea contexto de apilamiento (`z-index: auto`) para que visor, bandeja y diálogos queden sobre la navegación. Hay que revisar los modales de Minijuegos y LoL (fuera de destinos, sin captura).
7. Tarjeta OG y `api/tarjeta.js`: solo cambió el dibujo.

## 8. Riesgos de compatibilidad

- Personas con `estilo: "clasico"` verán la nueva identidad Nexo (es el estilo base). Libreta, Estadio y Estampas conservan sus reglas, pero algunos componentes nuevos (placas, franja de marcadores) heredan tokens y conviene revisarlos en esos tres estilos.
- Las fuentes nuevas suman unos 160 KB precargados la primera vez y luego quedan en caché.
- iOS < 16 no soporta `:has()` ni `color-mix()`. Tiene alternativas razonables, pero los colores mezclados se verían planos.
- La caché `nexo-shell-01` conserva su nombre porque lo exige la prueba. Para forzar que se actualicen clientes instalados, conviene subir la versión en un cambio coordinado con la prueba.

## 9. Cómo reproducir

```bash
cd telegram && npm ci
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium npm test
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium node tests/visual/capturas.mjs /tmp/capturas --anchos=320,390,430,768,1440
cd .. && python -m unittest laboratorio.test_evaluar
```

Las capturas comparativas (antes y después) están en `docs/capturas/`.
