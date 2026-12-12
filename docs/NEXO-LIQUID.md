# Nexo Liquid · Fase 6

Concepto interno: **NEXO LIQUID**. Marca visible: **NEXO**. Eslogan: *Deporte. Datos. Comunidad.*

Documentos de la segunda parte de la fase: [Sistema de diseño](NEXO-LIQUID-DESIGN-SYSTEM.md) (materiales por estilo, efectos, luz del equipo, componentes y movimiento), [Dirección creativa](NEXO-LIQUID-CREATIVE-DIRECTION.md), [Rendimiento](NEXO-LIQUID-PERFORMANCE.md) y [Handoff a Codex](HANDOFF-LIQUID-CODEX.md).

Esta fase rediseña la presentación del shell y de las pantallas principales. No cambia la API, los permisos, la base de datos, la sesión ni los contratos de `social.js`, `permanent-posts.js` y `post-comments.js`. Todos los IDs, atributos `data-*` y nombres accesibles que usan las pruebas y los módulos de Codex siguen en su sitio.

## Principio

| Capa | Material | Ejemplos |
| --- | --- | --- |
| Contenido | Sólido, legible, sin cajas innecesarias | Noticias, fotos, marcadores, estadísticas, publicaciones, comentarios, perfiles, gráficas, histórico |
| Controles | Cristal translúcido con reflejo, profundidad y desenfoque | Navegación, cabecera, menú, filtros, selectores, botones flotantes, diálogos, compositores, bandeja |

Los controles flotan sobre el contenido. La aplicación **no** es toda de cristal: el texto largo nunca se lee sobre un fondo translúcido.

## Archivos

- `telegram/styles/liquid.css`: tokens de materiales y composición. Se carga después de `nexo.css`.
- `telegram/app/liquid.js`: comportamiento del shell (cabecera que se compacta, indicador líquido, búsqueda del menú, refracción). Solo observa el estado que `main.js` ya publica; no toca datos ni sesión.
- `telegram/index.html`: capa `#nx-ambiente`, filtro SVG `#lq-refraccion`, titular `#nx-titular`, botón `#buscar-abrir`, portada `#ini-portada` y menú reagrupado.
- `telegram/sw.js`: `liquid.js`, `experiencia.js` y `liquid.css` están en el precaché del shell (`nexo-shell-10`).
- `telegram/app/experiencia.js`: experiencia Nexo Liquid, material por estilo, niveles de efectos y luz del equipo (solo en el dispositivo).

## Sistema de materiales

Todos los valores viven en `:root` de `liquid.css`, con variantes para modo oscuro.

| Token | Uso |
| --- | --- |
| `--lq-ligero` | Cristal ligero: controles pequeños (botones de cabecera, filtros, compositores) |
| `--lq-profundo` | Cristal profundo: paneles grandes (cápsula de navegación, menú, bandeja, diálogos) |
| `--lq-tinte` | Cristal tintado: control activo (indicador de la barra, fila actual del menú) |
| `--lq-solido` | Superficie sólida de contenido |
| `--lq-elevado` | Superficie sólida elevada con sombra de contacto |
| `--lq-reflejo` | Reflejo especular superior (capa de fondo) |
| `--lq-borde-alto` / `--lq-borde-bajo` | Borde de luz: más brillante arriba a la izquierda, se apaga abajo |
| `--lq-interior` | Sombra interior (canto del vidrio) |
| `--lq-contacto` / `--lq-contacto-alto` | Sombra de contacto con el contenido |
| `--lq-blur-1/2/3` | Desenfoque: 12, 22 y 40 px |
| `--lq-sat`, `--lq-bright` | Saturación y brillo de lo que queda detrás |
| `--lq-amb`, `--lq-amb-1/2/3` | Intensidad y colores de la iluminación ambiental |
| `--lq-r-control`, `--lq-r-panel`, `--lq-r-contenido` | Cápsula, panel (30 px) y contenido (22 px) |
| `--lq-muelle`, `--lq-suave` | Curvas de movimiento con inercia y de entrada |

Clases de utilidad: `.lq-cristal` (material), `.lq-luz` (borde de luz), `.lq-tintado`, `.lq-solido`, `.lq-elevado`.

El cristal reacciona a lo que hay detrás: `backdrop-filter` desenfoca, satura y aclara el fondo, el reflejo es un gradiente superior y el borde de luz es un `::before` enmascarado (`mask-composite: exclude`). En Chromium (Android y escritorio), `liquid.js` añade `.lq-refraccion` y la cápsula curva lo que pasa por detrás con un filtro SVG de desplazamiento. No se usa WebGL ni shaders.

Alternativas:
- Sin `backdrop-filter`: los rellenos pasan a opacos.
- `prefers-reduced-transparency`: superficies opacas y sin capa ambiental.
- `forced-colors`: bordes del sistema y `Highlight` para el destino activo.
- `prefers-reduced-motion`: sin estiramiento del indicador, sin entradas animadas ni zoom de portada.

## Atmósfera y Mi equipo

`#nx-ambiente` es una capa fija con tres focos de luz desenfocados. Sin equipo usa la marca (menta y azul); con equipo usa `--h1`, `--h2` y el acento accesible que ya calcula `aplicarTema()`. La intensidad se elige en cuatro niveles (Desactivada, Sutil, Equilibrada, Inmersiva) guardados en el dispositivo; si no se elige, sale de la opción existente **Poco / Mucho** de Mi equipo, sin campos nuevos sincronizados (ver [Sistema de diseño](NEXO-LIQUID-DESIGN-SYSTEM.md#5-luz-de-tu-equipo)). Si hay foto de fondo (`body.con-fondo`), la atmósfera baja para no competir.

El color del club ilumina fondos: la portada del Inicio, la banda de Mi equipo, la identidad del Perfil y el menú. **No** tiñe textos ni botones. Los colores semánticos (`--win`, `--loss`, `--live`, `--warn`) no cambian.

## Shell

- **Cabecera integrada**: sin barra ni línea. Botón de menú y cápsula (búsqueda, avisos) de cristal. Cada sección abre con un titular grande (`#nx-titular`) que se desplaza con el contenido. Al salir de la vista, `body.nx-compacto` muestra el título corto en la cabecera. Al desplazarse aparece una banda de lectura que se desvanece hacia abajo (`body.nx-desplazado`). En Inicio y Perfil la cabecera flota en blanco sobre la portada.
- **Actualizar**: en pantallas táctiles, el gesto de jalar hacia abajo desde arriba actualiza los datos y abre las historias. Alternativas accesibles: el botón `#refrescar` sigue en el DOM (visible con puntero fino y al recibir foco con teclado) y la fila «Actualizar datos» del menú.
- **Navegación**: una sola cápsula flotante de cristal profundo, separada del borde y con `safe-area`. Contiene los cinco destinos (Inicio, Deportes, Comunidad, Bitácora y Perfil) con iconografía propia y un indicador tintado que se desliza con inercia y se estira en la dirección del movimiento (`.lq-moviendo`, `--nav-dir`). En escritorio se convierte en un riel vertical flotante con la marca arriba.
- **Menú**: hoja ambiental de cristal profundo con luz del equipo, búsqueda local (`#menu-buscar`, sin red) y filas limpias sin cajas. No repite los destinos de la barra (`.en-nav`, que siguen en el DOM para favoritos, «Tu menú» y la búsqueda). Grupos: Exploración deportiva, Investigación y Laboratorio, Herramientas personales, Configuración, Ayuda y Administración (solo el dueño). Un grupo sin filas visibles se oculta solo. El botón de búsqueda de la cabecera abre el menú con el campo enfocado.

## Pantallas

- **Inicio**: portada a sangre detrás de la cabecera. Usa la foto de la nota principal **real** (`notaPortada`: primera noticia con enlace e imagen HTTPS) con su titular y fuente. Esa nota no se repite en el módulo Noticias. Sin foto, o con Noticias oculto, queda la atmósfera del equipo con su escudo como textura. Los marcadores son una banda sólida continua. Los encabezados de módulo son tipográficos, sin adornos. Reordenar, ocultar y personalizar módulos funciona igual.
- **Mi equipo**: banda con la luz del club, escudo grande como textura, forma reciente y próximo partido sobre cristal oscuro.
- **Comunidad**: los compositores (`#pub`, `#nx-posts-form`, comentarios) son cristal flotante. Publicaciones y comentarios son contenido sólido separado por aire.
- **Perfil**: la pestaña abre directamente el perfil social. La identidad (`#nx-perfil-identidad`) es una portada protagonista con avatar, nombre, equipo y cifras autorizadas (sin dinero), seguida de pestañas de actividad y la vista social (`#nx-social`). Los ajustes (`#nx-perfil-ajustes`) viven en la pantalla propia `#configuracion`, a la que lleva el engranaje `#pf-config-abrir`.

## Pruebas y revisión visual

- `npm test` en `telegram/`.
- `node tests/visual/capturas.mjs <salida> --anchos=320,384,390,430,768,1440` con datos de prueba claramente identificados. No contacta servicios externos.
- `node tests/visual/accesibilidad.mjs` y `node tests/visual/rendimiento.mjs` (medición emulada).
