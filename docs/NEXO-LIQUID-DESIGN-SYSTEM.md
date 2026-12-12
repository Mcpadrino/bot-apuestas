# Nexo Liquid · Sistema de diseño

Este es el sistema visual de Fase 6, rama `nexo/fase6-liquid`. Documentos relacionados:

- La base (tokens `--lq-*`, shell, cabecera, menú y navegación) está en [NEXO-LIQUID.md](NEXO-LIQUID.md).
- La decisión creativa (Obsidian, Editorial y Atmosphere) está en [NEXO-LIQUID-CREATIVE-DIRECTION.md](NEXO-LIQUID-CREATIVE-DIRECTION.md).
- El rendimiento está en [NEXO-LIQUID-PERFORMANCE.md](NEXO-LIQUID-PERFORMANCE.md).
- La entrega a Codex está en [HANDOFF-LIQUID-CODEX.md](HANDOFF-LIQUID-CODEX.md).

## 1. Principio

**El contenido es sólido y los controles son de cristal.** El contenido (noticias, fotos, marcadores, publicaciones, perfiles e histórico) se lee siempre sobre una superficie opaca, sin cajas innecesarias y separado por aire y tipografía. Los controles flotan encima: navegación, cabecera, filtros, compositores, menús, bandeja y diálogos.

El color del equipo ilumina el **fondo**, nunca el texto ni los colores de estado. Los colores semánticos `--win`, `--loss`, `--live` y `--warn` no cambian con el tema. Ningún estado se comunica solo con color: también llevan texto, un icono o una marca.

## 2. Estado visual en `<html>`

`telegram/app/experiencia.js` publica estos atributos y clases. Todo el CSS de materiales depende de ellos.

| Atributo / clase | Valores | Origen |
| --- | --- | --- |
| `data-material` | `liquid`, `solido`, `papel`, `estampa`, `ahumado`, `claro`, `plano`, `neon`, `equipo` | Estilo y preset del tema (ver §3) |
| `data-tono` | `oscuro`, `claro` | Modo efectivo del tema |
| `data-fx` | `ligero`, `equilibrado`, `completo`, `medida` | Nivel de efectos (§4) |
| `data-ambiente` | `off`, `sutil`, `equilibrada`, `inmersiva` | Luz del equipo (§5) |
| `.fx-sin-transparencia`, `.fx-sin-desenfoque`, `.fx-sin-anim` | presentes o ausentes | Interruptores de efectos |

## 3. Materiales

Cada estilo tiene su propio material, porque no todos llevan el mismo cristal. **Nexo Liquid** es la experiencia principal para cuentas nuevas. Los estilos existentes siguen ahí y conservan la preferencia de quien ya los usaba.

| Material | Estilo / preset que lo usa | Carácter |
| --- | --- | --- |
| `liquid` · oscuro | **Nexo Liquid** (dirección *Obsidian*) | Fondo `#06080D`, cristal neutro y profundo, filo de luz blanco, indicador con línea menta, tipografía grande |
| `liquid` · claro | **Nexo Liquid** (dirección *Editorial*) | Papel `#F6F4EF`, cristal blanco saturado, indicador negro sólido, encabezados con filete de 2 px |
| `solido` | Original, Clásico | Controles opacos, filo de línea, sin reflejo; la luz queda de fondo suave |
| `papel` | Libreta, Retro | Papel opaco, filo de tinta, esquinas de cuaderno |
| `estampa` | Estampas | Calcomanía: contorno de 2 px y sombra dura desplazada |
| `ahumado` | Estadio | Cristal ahumado de tribuna nocturna, filo LED del acento |
| `claro` | Editorial (preset) | Cristal claro poco saturado, sin luz de color |
| `plano` | Minimal | Sin luz ni reflejos, solo líneas finas |
| `neon` | Neón | Cristal nocturno con filo que brilla en el acento |
| `equipo` | Mi equipo (preset) | El cristal toma los colores del club (`--h1`, `--h2`, `--h3`) |

Los materiales opacos (`solido`, `papel`, `estampa` y `plano`) no usan `backdrop-filter`.

### Anatomía del cristal

```
background: var(--lq-reflejo),                          ← reflejo especular superior
            linear-gradient(var(--lq-velo) 0 0),        ← velo del color del club (luz Equilibrada/Inmersiva)
            var(--lq-relleno);                          ← --lq-ligero | --lq-profundo | --lq-tinte
backdrop-filter: blur(var(--lq-desenfoque)) saturate(var(--lq-sat)) brightness(var(--lq-bright));
::before → filo de luz enmascarado: var(--lq-filo, gradiente --lq-borde-alto → --lq-borde-bajo)
box-shadow: var(--lq-interior), var(--lq-contacto)
```

Cada material solo redefine los tokens; los componentes no cambian. Tokens que se añadieron sobre los de [NEXO-LIQUID.md](NEXO-LIQUID.md):

| Token | Uso |
| --- | --- |
| `--lq-velo` | Velo de color del club sobre el cristal (transparente por defecto) |
| `--lq-filo` | Sustituye el gradiente del filo de luz (tinta, LED, contorno o nada) |
| `--lq-relleno` | Relleno elegido por cada componente |
| `--lq-amb-nivel` | Intensidad de la luz del equipo según el nivel (0,24, 0,55 o 0,95) |
| `--lq-amb-factor` | Cuánto acepta la luz cada material: 0 en Minimal, 1,15 en Mi equipo |

## 4. Niveles de efectos

Se eligen en **Personalización → Efectos visuales**: Ligero, Equilibrado o Completo, más cuatro interruptores. Tocar un interruptor pasa el nivel a `medida` (la nota dice «Ajustado a tu medida»).

| | Ligero | Equilibrado | Completo |
| --- | :-: | :-: | :-: |
| Transparencias | — | ✓ | ✓ |
| Desenfoque | — | ✓ (16 / 24 px) | ✓ (22 / 40 px) |
| Animaciones no esenciales | — | ✓ | ✓ |
| Iluminación (luz del equipo) | — | ✓ | ✓ |
| Refracción SVG de la cápsula (solo Chromium y material `liquid`) | — | — | ✓ |

- **La app funciona igual con todo apagado.** Sin desenfoque, una regla global quita todo `backdrop-filter` y los rellenos pasan a casi opacos. Sin transparencias, todo control es sólido.
- **Sin animaciones**, las transiciones y animaciones duran 1 ms (así siguen llegando los eventos de fin) y no hay View Transitions ni clip-path.
- **Nivel inicial:** «Equilibrado» si el dispositivo tiene `saveData`, 4 GB de memoria o menos, o 4 núcleos o menos; si no, «Completo».
- **Preferencias del sistema:** `prefers-reduced-motion`, `prefers-reduced-transparency` y `forced-colors` siempre ganan a estos ajustes.

## 5. Luz de tu equipo

Se elige en **Personalización → Luz de tu equipo**: Desactivada, Sutil, Equilibrada o Inmersiva.

- **Desactivada**: sin capa ambiental; la marca de agua del escudo casi desaparece.
- **Sutil**: luz de fondo baja.
- **Equilibrada**: luz media y un velo del 10 % del color del club sobre el cristal.
- **Inmersiva**: luz alta, velo del 24 % (12 % en claro) y el indicador de la barra con halo del club.

**Valor por defecto.** Si no se elige nada, la intensidad Poco / Mucho de Mi equipo, ya sincronizada, se traduce a Equilibrada / Inmersiva. Sin equipo se usa la luz de la marca (menta y azul) al 70 %. Con foto de fondo, la luz baja al 40 %. La luz **nunca** tiñe texto, botones ni colores de estado.

## 6. Componentes nuevos

| Componente | Selector | Notas |
| --- | --- | --- |
| Cabecera de perfil | `#nx-perfil-identidad.pf-cab`, `#pf-tj-portada`, `.pf-cab-fila` | Portada protagonista (foto propia o luz del club), avatar grande, nombre, frase, chip del equipo y cifras autorizadas |
| Cifras del perfil | `dl#pf-tj-cifras` | Apuestas cerradas, % acertadas y racha. **Nunca muestra dinero** |
| Pestañas de actividad | `#pf-pestanas` (sticky, cristal) | Espejo del `<select id="nx-social-modo">` de Codex: el select sigue siendo la fuente de verdad (§9) |
| Muro de fotos | `#pf-tj-muro.pf-muro` | Cuadrícula 3 columnas; imágenes vía `showPostImage(..., { background, lazy })` |
| Configuración | `#v-configuracion`, `.cf` | Pantalla propia con grupos Cuenta, Experiencia, Privacidad y seguridad, y Sesión |
| Interruptor | `.interruptor > input[role=switch]` | Con marca ✓ al encenderse: el estado no depende solo del color |
| Selector de 4 | `.seg.seg4` | 2 × 2 por debajo de 380 px |
| Compositor flotante | `#pub-flotante` → `#pub.hoja` | Botón flotante que se expande a hoja completa desde su posición (`--hoja-ox/oy`) |
| Etiqueta de tipo | `.msg[data-tipo] .pub-tipo` | Jugada, foto, noticia, análisis u opinión, con icono y texto. Foto a sangre en las publicaciones con foto |
| Filtros de avisos | `#bj-filtros [data-f]` | Todos, Sin leer, Comunidad, Bitácora, Sorteos y Sistema, con contador |
| Grupo de aviso | `.bj-item[data-grupo]` | Tono propio por grupo, icono y prefijo «Sin leer.» para lectores de pantalla |
| Esquema del laboratorio | `.lab-hero .lab-esquema` | SVG ilustrativo (`aria-hidden`), sin números; el índice numerado es un riel |

## 7. Movimiento

| Transición | Técnica | Origen |
| --- | --- | --- |
| Entre destinos | View Transitions API (`transition()` en `liquid.js`) | — |
| Foto del muro al visor | View Transition con `view-transition-name: nx-foto`, tras `decode()` | La miniatura tocada |
| Marcador a ficha | WAAPI `clip-path: inset()` sobre el panel | `.juego`, `.nx-score` o fila tocada |
| Avatar a historia | `clip-path: circle()` (`hzDesdeAvatar`) | `--hz-ox/oy`, a partir del último toque |
| Compositor | `lqHoja` + fondo `0 0 0 100vmax` | `--hoja-ox/oy` del botón flotante |
| Menú y bandeja | escala con origen en su botón (`bjEmerge`) | Botón de menú, campana |
| Bienvenida tras entrar | `nxBienvenida` (900 ms, decorativa) | — |

Reglas:

1. **Ninguna acción espera a una animación**: el DOM cambia en el mismo turno y la animación solo decora.
2. Todas se omiten con `prefers-reduced-motion`, con «Animaciones no esenciales» apagado y bajo automatización (`navigator.webdriver`).
3. Sin View Transitions, el cambio es inmediato.

## 8. Pantallas

- **Inicio**: portada inmersiva con la foto real de la nota principal; marcadores en banda continua; Mi equipo como banda ambiental.
- **Deportes**: números expresivos, sin contenedores por equipo ni por estadística; el cristal solo está en los filtros; la ficha se abre desde el marcador.
- **Comunidad**: publicaciones sin tarjetas con borde, tipos diferenciados y fotos protagonistas. El compositor está colapsado, se abre al enfocarlo y, al desplazarse, pasa a botón flotante que se expande en hoja. Las historias se abren desde el avatar con controles translúcidos.
- **Perfil**: la pestaña abre directamente el perfil social. Un icono discreto (`#pf-config-abrir`) lleva a Configuración. El perfil ajeno se distingue: sin edición, con Seguir, Bloquear y Reportar, y `body.pf-ajeno`.
- **Bitácora**: identidad analítica; ganancias y pérdidas con el mismo peso visual (signo, color y texto). Los cálculos no se tocaron.
- **Laboratorio**: portada técnica con cuadrícula y esquema ilustrativo, e índice numerado. Melate y Progol siguen. Sin promesas de predicción.
- **Avisos**: agrupados por día, filtros por tipo, «Marcar todo leído» y lectura individual intactos. No se borra nada.
- **Acceso**: marca protagonista a sangre, sin tarjeta, campos de cristal. Con el teclado abierto, la portada se pliega (`:has(.acc-panel :focus)`). En escritorio, dos columnas.

## 9. Accesibilidad

- Auditoría automática (`tests/visual/accesibilidad.mjs`) sin hallazgos en: login, inicio, hoy, comunidad, resultados, perfil, laboratorio, diseño, avisos, configuración, Melate y Progol.
- Objetivos táctiles de 44 px o más en los controles nuevos; foco visible en todos.
- Las pestañas de actividad son botones con `aria-pressed`. El `<select>` original queda `aria-hidden`, con `tabIndex = -1` y clase `.pf-espejo` (oculto, pero en el DOM y funcional). Un `MutationObserver` sincroniza ambos cuando el módulo social oculta o muestra la etiqueta.
- La legibilidad del texto sobre cristal se protege con rellenos casi opacos cuando no hay desenfoque.
