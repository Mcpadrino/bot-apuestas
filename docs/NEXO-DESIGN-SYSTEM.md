# Nexo · Sistema de diseño (fase 3)

> **Fase 6:** la capa Nexo Liquid (materiales, cápsula de navegación, cabecera integrada, menú ambiental y portadas) se documenta en [`NEXO-LIQUID.md`](NEXO-LIQUID.md) y se aplica encima de este sistema. Marca, tipografía, color semántico y personalización siguen definidos aquí.

**Deporte. Datos. Comunidad.**

Nexo es una red social deportiva independiente. No es una casa de apuestas. La interfaz tiene que leerse como la portada de un periódico deportivo con marcadores vivos y una conversación entre amigos, no como un casino ni como una plantilla SaaS.

Archivos fuente:

| Capa | Archivo |
| --- | --- |
| Tokens (color, tipografía, espacio, forma, movimiento) | `telegram/styles/tokens.css` |
| Estilos heredados de V1/V2 (no se borraron) | `telegram/styles/global.css` |
| Sistema Nexo: shell, componentes y pantallas | `telegram/styles/nexo.css` (carga después de `global.css`) |
| Marca e íconos (generador) | `telegram/brand/generar-marca.mjs`, `telegram/brand/iconos.mjs` |
| Sprite de íconos en la página | `telegram/index.html`, entre `<!-- iconos:inicio -->` y `<!-- iconos:fin -->` |

Para regenerar marca, íconos PWA y sprite: `cd telegram && PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium node brand/generar-marca.mjs`.

---

## 1. Marca

### Isotipo

Una **N** hecha con dos pilares inclinados y una banda diagonal en menta que los cruza. Las tres piezas son tres ideas a la vez: la letra, dos equipos conectados por un dato y una jugada en diagonal. La geometría vive en una retícula de 48 unidades. La inclinación es k = 0.18 (unos 10°) y el ancho de trazo es 6.5. La misma inclinación (`--skew: -10deg`) se repite en las placas de estado, la franja del equipo y las líneas decorativas: es la firma visual del sistema.

### Logotipo

El wordmark **NEXO** usa la N del isotipo como primera letra y una O con forma de pista de estadio. No se usa “N NEXO”: el isotipo ya es la N.

| Versión | Archivo |
| --- | --- |
| Isotipo sobre oscuro, sobre claro y monocromo | `brand/nexo-isotipo.svg`, `-claro.svg`, `-mono.svg` |
| Logotipo sobre oscuro, sobre claro y monocromo | `brand/nexo-logo.svg`, `-claro.svg`, `-mono.svg` |
| Logotipo con eslogan | `brand/nexo-logo-eslogan.svg`, `-eslogan-claro.svg` |
| Favicon vectorial | `favicon.svg` |
| PWA (any + maskable) | `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png` |
| Apple touch | `apple-touch-icon.png` (180 px) |
| Insignia de notificación | `badge-96.png` |
| Imagen para compartir | `brand/nexo-og.png` |
| Íconos de notificaciones por tipo | `iconos/*.png` |

En la página, el logotipo y el isotipo se dibujan con `<use href="#nx-logo">` y `<use href="#nx-iso">`. Toman `currentColor` para la tinta y `--logo-nexo` para la banda.

**Bitácora** queda solo como nombre de la sección de registro personal. No se renombraron tablas, RPC, variables de entorno ni identificadores internos.

---

## 2. Color

### Paleta de marca (estable en todos los temas)

| Token | Valor | Uso |
| --- | --- | --- |
| `--nx-ink` | `#0B1220` | Fondo oscuro, portadas de datos, acceso |
| `--nx-graphite` | `#141C2B` | Superficies oscuras |
| `--nx-slate` | `#243247` | Líneas en oscuro |
| `--nx-mist` | `#EAF0F6` | Texto sobre tinta |
| `--nx-cloud` | `#F6F8FB` | Fondo claro de marca |
| `--nx-mint` | `#33D1A0` | Acento de marca (oscuro) |
| `--nx-mint-deep` | `#087A5A` | Acento de marca en claro (4.8:1 sobre `#F2F4F7`) |
| `--nx-blue` | `#2D6BFF` | Señal: foco, Laboratorio, información |
| `--nx-orange` | `#FF8A3D` | Pulso: en vivo |
| `--nx-red` | `#FF5D5D` | Alerta y pérdida |
| `--nx-amber` | `#FFC247` | Destacado puntual (mejor acierto, práctica) |

El menta **no** se usa en todo. Se reserva para la acción principal, el destino activo, el aro de historias sin ver y la marca. Los estados tienen su propio color:

| Rol | Claro | Oscuro | Siempre acompañado de |
| --- | --- | --- | --- |
| En vivo `--live` | `#B5410A` | `#FF8A3D` | placa “En vivo · minuto” y punto |
| Ganó `--win` | `#087A5A` | `#33D1A0` | texto “Ganó”/signo `+` |
| Perdió `--loss` | `#C93434` | `#FF6B6B` | texto “Perdió”/signo `−` |
| Pendiente `--pend` | `#A35A06` | `#FFB547` | texto “En juego” |
| Información/Lab `--info` | `#2156E0` | `#7EA6FF` | placa “Laboratorio” |

### Roles de tema

`--bg`, `--surface`, `--surface-2`, `--line`, `--line-strong`, `--fg`, `--muted`, `--faint`, `--accent`, `--accent-ink`, `--focus`, `--nav-bg`.
Modo claro por defecto. El oscuro se activa con `prefers-color-scheme` o con `data-theme="dark"`, que es como lo fuerzan las preferencias.

Contraste medido (WCAG 2.x) sobre `--bg`, `--surface` y `--surface-2`:

| Texto | Claro | Oscuro |
| --- | --- | --- |
| `--fg` | 16.2–18.7 | 13.4–16.3 |
| `--muted` | 5.5–6.4 | 5.9–7.1 |
| `--faint` | 4.7–5.4 | 4.9–5.9 |
| `--accent` | 4.6–5.3 | 7.9–9.6 |
| `--live` | 4.9–5.6 | 6.5–8.0 |

`app/theme.js` (`accessibleAccent`) ajusta el acento personalizado o del equipo hasta lograr 4.5:1 contra **todos** los fondos: los de Nexo (`#0B1220`, `#141C2B`, `#1B2537`, `#F2F4F7`, `#EBEFF4`, `#FFFFFF`) y los de V1/V2.

---

## 3. Tipografía

Fuentes libres (OFL), servidas desde `/fonts`, sin Google Fonts. Las dos principales se precargan.

| Familia | Uso | Token |
| --- | --- | --- |
| **Archivo** variable (peso 100–900, ancho 62–125 %) | Texto, interfaz y títulos de sección | `--font-body`, `--font-head`, `--font-mono` |
| **Barlow Condensed** 600/700/700 itálica | Cifras de marcador, rótulos, titulares de portada, saludo | `--font-display` |
| Caveat, DotGothic16, Bricolage Grotesque | Solo estilos Libreta, Estadio y Estampas | (las fija cada estilo) |

Escala: `--t-2xs` 11 px · `--t-xs` 12 · `--t-sm` 13 · `--t-base` 15 · `--t-md` 17 · `--t-lg` 21 · `--t-xl` 28 · `--t-2xl` 38 · `--t-3xl` 52.
Las cifras usan `font-variant-numeric: tabular-nums` (`.num`). Los rótulos (`.nx-h`, `.label`) van en Barlow Condensed en mayúsculas con espaciado de 0.14em.

Las fuentes de IBM Plex, Inter y Bricolage se evaluaron. Archivo se eligió porque su eje de ancho da titulares semiexpandidos y texto normal con un solo archivo de 90 KB. Barlow Condensed tiene el carácter de marcador que pedía el producto.

---

## 4. Espacio, forma y elevación

- Espacio: `--s-1` 4 · `--s-2` 8 · `--s-3` 12 · `--s-4` 16 · `--s-5` 20 · `--s-6` 24 · `--s-7` 32 · `--s-8` 48.
- Radios: `--r-sm` 8 · `--r-md` 12 · `--r-lg` 18 · `--r-pill` 999 · `--r-plate` 3. Redondeo moderado: tarjetas 12, portadas 18, chips en píldora y placas casi rectas.
- Elevación: casi plana. `--shadow-1` para separar y `--shadow-2` solo en capas flotantes (bandeja, barra de tableta). Nada de glassmorphism. La única transparencia con desenfoque es la cabecera fija, para que el contenido se lea al pasar por debajo.
- Objetivo táctil: `--tap` 44 px. Botones de icono de 40–44 px.

---

## 5. Lenguaje gráfico

1. **Nodo + línea**: el encabezado de sección `.nx-h` empieza con un nodo y un trazo, como una conexión. La misma idea forma la red del acceso.
2. **Geometría de campo**: líneas de cancha en el acceso y retícula de 28 px en las portadas de datos (`.summary.hero`, `.fc-marc`).
3. **Placas inclinadas** `.nx-plate` (`vivo`, `final`, `prox`, `gana`, `pierde`, `lab`): fondo con `skewX(var(--skew))` y texto recto. Siempre llevan texto, no solo color.
4. **Franja de equipo**: banda con `--h1 → --h3` y una diagonal translúcida. Aparece en Mi equipo, en la tarjeta de perfil y en la cabecera cuando la intensidad es “mucho”.
5. **Composiciones variadas**: el Inicio no es una pila de tarjetas iguales. Tiene franja horizontal (marcadores), portada con nota principal y breves numeradas, banda de color (equipo), lista conversacional (comunidad) y plano técnico (Laboratorio).

Iconografía: sprite SVG propio de 56 íconos de trazo 1.75 en retícula 24 (`brand/iconos.mjs`). Las reacciones 🔥👍😂 siguen siendo emojis porque son **datos** guardados en la base, no iconografía. Los emojis que escribe cada persona se respetan.

---

## 6. Componentes

| Componente | Clase | Notas |
| --- | --- | --- |
| Cabecera fija | `.nx-top` | Menú, logotipo o sección actual con su padre, campana y actualizar |
| Navegación principal | `#v2-nav` | Barra inferior de 5 destinos con indicador deslizante (`--nav-i`); barra flotante en tableta; riel lateral con “Explorar” en ≥1024 px |
| Encabezado de sección | `.nx-h` + `.nx-h-acc` | Rótulo con nodo; acción opcional a la derecha |
| Placa de estado | `.nx-plate.{vivo,final,prox,gana,pierde,lab}` | Texto obligatorio |
| Ficha de marcador | `.nx-score` (con `.ini-fila.nexo-match`) | Placa, liga, dos equipos, ganador en peso; se lee entera con `aria-label` |
| Franja | `.nx-franja` | Scroll horizontal con snap en móvil; retícula en escritorio |
| Nota | `.ini-nota` | Título como enlace real; la tarjeta entera es clicable con `a::after` |
| Estado vacío o error | `.nx-estado` vía `estadoNexo()` | Ícono, título, explicación y “Reintentar” cuando aplica |
| Esqueleto | `.nx-skel` | Brillo desactivado con movimiento reducido |
| Lista de ajustes | `.nx-lista` | Ícono, título, descripción y chevron |
| Portada de datos | `.summary.hero` | Tinta con barra de acento por tipo: menta (bot), violeta (libre), ámbar (práctica), azul (modelos) |
| Experimento | `.lab-exp` | Laboratorio |
| Vista previa de estilo | `.preset > .pv` | Miniatura con los colores reales del estilo |

---

## 7. Movimiento

- Solo `transform` y `opacity`. Duraciones de 120, 220 y 360 ms con `--ease-out`.
- Entrada escalonada de módulos del Inicio (`--i` × 45 ms), indicador de navegación deslizante, entrada del visor de historias y trazo de la red del acceso.
- `prefers-reduced-motion: reduce` desactiva entradas, brillos, latido del punto en vivo y trazos (`global.css` ya reducía el resto).

---

## 8. Personalización (no negociable)

Todo lo que una persona tenga guardado sigue funcionando. El objeto `tema` (localStorage `mi-tema` + operación `tema` en la cuenta) no cambió de forma.

| Preferencia | Estado |
| --- | --- |
| Estilo `clasico`/`libreta`/`estadio`/`estampas` | Igual. `clasico` se muestra como **Nexo** (solo cambia el rótulo) |
| Estilos listos | Se conservan `original`, `estadio`, `neon`, `clasico`, `retro`, `equipo`. Se **agregan** `editorial` y `minimal`. Cada uno muestra una vista previa real |
| Color principal, modo, fondo, fuerza, letra, esquinas | Igual |
| Colores del equipo e intensidad | Igual; la intensidad “mucho” ahora tiñe la cabecera con una franja |
| Orden y módulos ocultos del Inicio | Igual. Se agregó la clave `laboratorio` al final. Las claves nuevas no alteran órdenes guardados (`home.js`) |
| Favoritos y secciones ocultas del menú | Igual |

---

## 9. Pantallas

- **Acceso**: portada de tinta con geometría de campo y red de nodos, titular “Deporte. Datos. Comunidad.” y panel de acceso. Las opciones de invitación, Telegram y marcadores sin cuenta están en desplegables accesibles. No se simula recuperación de contraseña.
- **Inicio**: saludo con fecha, historias, marcadores, Mi equipo, portada de noticias, comunidad y Laboratorio. Los módulos opcionales (registro, pendientes, rendimiento y mercado) siguen ocultos hasta que alguien los active. En escritorio usa una retícula de 12 columnas.
- **Deportes**: fichas de partido con la gramática de marcador. La ficha de partido es un marcador de estadio.
- **Comunidad**: historias dentro de la página, composer compacto (foto, enlace y duración como íconos con nombre) y feed editorial a ancho completo. Las publicaciones propias llevan un filete de acento.
- **Historias**: aro de acento sin degradado, “ya vista” en gris y resultado con ícono. Fuera de Inicio y Comunidad, las historias nuevas se anuncian con un punto en el destino Comunidad.
- **Bitácora**: portadas de datos sobrias. Ganancias y pérdidas usan color y signo. El control de cantidades privadas no cambió.
- **Perfil**: tarjeta de identidad y lista de ajustes. El perfil público no muestra dinero salvo lo que el servidor ya autoriza.
- **Laboratorio**: plano técnico en azul. Melate y Progol se mantienen, y los modelos y las métricas no cambiaron.

---

## 10. Accesibilidad

- Foco visible `--focus` en todos los controles. En notas clicables el foco rodea la tarjeta completa.
- Botones de icono con `aria-label` o texto `.sr-only`. Los íconos decorativos llevan `aria-hidden`.
- La información nunca va solo en color: las placas tienen texto, la forma reciente usa G/E/P con descripción y los resultados llevan signo.
- Textos de 11 px como mínimo, solo en rótulos en mayúsculas. El texto corrido usa 13–15 px.
- Objetivos táctiles de 40–48 px. Se respetan las áreas seguras (`env(safe-area-inset-*)`).
- Sin desbordes horizontales a 320 px (lo comprueba `tests/visual/capturas.mjs`).
