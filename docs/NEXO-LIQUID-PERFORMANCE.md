# Nexo Liquid · Rendimiento

> **Todas las cifras de este documento son emuladas.** Se midieron en Chromium sin interfaz, en un contenedor en la nube y sin GPU, con datos de prueba servidos por `tests/visual/fixture-server.mjs`. **No** equivalen a un teléfono real. **No** se afirma que Nexo alcance 60 o 120 FPS en el Samsung Galaxy S25+ ni en ningún otro dispositivo, porque no se probó en uno.

## Método

Script: `telegram/tests/visual/rendimiento.mjs`. Se ejecutó igual sobre las dos versiones:

- **Antes**: `origin/nexo/fase5-social` (`4679d5a`), en un worktree aparte.
- **Después**: `nexo/fase6-liquid` con el estilo Nexo Liquid y efectos «Completo».

```bash
cd telegram
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium node tests/visual/rendimiento.mjs --etiqueta=despues --repeticiones=3 --json=salida.json
```

Condiciones de cada medición:

- Teléfono de 390 × 844 px, DPR 2, táctil, modo oscuro, escenario «equipo» (con Mi equipo y luz del club).
- Caché del navegador desactivada y Service Worker bloqueado: es siempre la primera visita, el peor caso.
- Se aborta toda la red externa.
- Se toma la mediana de 3 repeticiones por caso.

| Caso | Red | CPU |
| --- | --- | --- |
| Red normal | sin límite (servidor local) | 1× |
| Red lenta emulada | 150 ms de latencia, 1,6 Mbit/s de bajada (≈ «Fast 3G») | 4× más lenta (`Emulation.setCPUThrottlingRate`) |
| Desplazamiento | sin límite | 4× |
| Efectos Ligero | sin límite | 4×, con `nivel: "ligero"` (sin transparencia, desenfoque, animaciones ni iluminación) |

Qué se mide:

- **Carga, FCP y LCP**: `performance` y `PerformanceObserver`.
- **Bytes** de HTML, CSS y JS sin comprimir, porque el servidor local no comprime.
- **Capas de cristal**: elementos visibles en pantalla con `backdrop-filter` distinto de `none`.
- **Desplazamiento de Inicio**: 90 cuadros con `requestAnimationFrame`. Para cada uno se registra su duración y, con `Performance.getMetrics` de CDP, el tiempo del hilo principal en recálculo de estilo, maquetación, script y tareas.

## Resultados (emulados)

### Primera carga, red normal, CPU 1×

| | Antes (Fase 5) | Después (Liquid) | Diferencia |
| --- | ---: | ---: | ---: |
| Evento `load` | 132 ms | 189 ms | +57 ms |
| FCP | 88 ms | 148 ms | +60 ms |
| LCP | 228 ms | 380 ms | +152 ms |
| CSS (sin comprimir) | 181 KB | 264 KB | +83 KB |
| JS (sin comprimir) | 534 KB | 564 KB | +30 KB |
| HTML (sin comprimir) | 105 KB | 114 KB | +9 KB |
| Nodos del DOM | 2 446 | 2 625 | +179 |
| Capas de cristal visibles | 3 | 5 | +2 |

### Red lenta emulada, CPU 4×

| | Antes | Después | Diferencia |
| --- | ---: | ---: | ---: |
| Evento `load` | 5 696 ms | 6 185 ms | +489 ms (+8,6 %) |
| FCP | 2 604 ms | 3 020 ms | +416 ms |
| LCP | 6 252 ms | 6 784 ms | +532 ms |

### Desplazamiento de Inicio, CPU 4× (90 cuadros)

| | Antes | Después (Completo) | Después (Ligero) |
| --- | ---: | ---: | ---: |
| Duración mediana del cuadro | 16,7 ms | 16,7 ms | 16,7 ms |
| p95 del cuadro | 16,7 ms | 16,8 ms | 16,8 ms |
| Cuadros > 34 ms | 0 | 0 | 0 |
| Recálculo de estilo (total) | 28,7 ms | 52,9 ms | 22,5 ms |
| Script (total) | 26,5 ms | 29,5 ms | 23,2 ms |
| Tareas del hilo principal (total) | 148 ms | 197 ms | 148 ms |
| Capas de cristal visibles | 3 | 5 | 0 |

### Peso comprimido del shell (gzip -9, medido sobre los archivos)

Vercel sirve los estáticos comprimidos, así que esta es la cifra relevante para la red:

| | Antes | Después | Diferencia |
| --- | ---: | ---: | ---: |
| `styles/*.css` | 36,3 KB | 55,3 KB | +19,0 KB (`liquid.css`) |
| `app/*.js` | 167,2 KB | 177,7 KB | +10,5 KB (`liquid.js`, `experiencia.js`, `main.js`) |
| `index.html` | 25,0 KB | 26,9 KB | +1,9 KB |
| Shell completo (CSS + JS + HTML + SW) | 230,5 KB | 261,9 KB | +31,4 KB (+13,6 %) |

## Lectura

- **Coste de carga.** Liquid añade unos 31 KB comprimidos, casi todo `liquid.css`. En la red lenta emulada eso es alrededor de medio segundo más en la **primera** visita. Después, el Service Worker (`nexo-shell-10`) sirve el shell desde caché, y esta medición lo bloquea a propósito.
- **Desplazamiento.** En este entorno **no hay cuadros perdidos** con CPU 4×. La duración del cuadro está fijada a 16,7 ms porque Chromium sin interfaz va a un vsync virtual de 60 Hz. Por eso esa columna **no** dice cuántos FPS tendría un teléfono, y no se usa como prueba de fluidez. Lo comparable es el trabajo del hilo principal:
  - con efectos Completo, el recálculo de estilo casi se duplica, de 0,32 a 0,59 ms por cuadro, por la cabecera que se compacta y el titular;
  - con Ligero vuelve a la cifra de Fase 5 o queda por debajo.
- **Lo que no se mide aquí.** El coste real de `backdrop-filter` se paga en la GPU, en la composición, y un navegador sin GPU no lo refleja. Por eso el número de capas de cristal se mide y se acota, en lugar de inferir FPS:
  - Inicio tiene 5 capas visibles: cabecera, cápsula de la cabecera, navegación, indicador y el control flotante del Inicio;
  - con Ligero, o con cualquier material opaco, hay 0.

## Medidas que contienen el coste

- **Cristal solo en controles.** El contenido nunca lleva `backdrop-filter`.
- **Nivel inicial según el dispositivo.** Con `saveData`, `deviceMemory ≤ 4` o `hardwareConcurrency ≤ 4`, Nexo Liquid empieza en «Equilibrado», que no usa la refracción SVG de la cápsula. El resto empieza en «Completo». La persona puede cambiarlo en Personalización.
- **«Ligero» y el interruptor «Desenfoque».** Cualquiera de los dos apaga todo `backdrop-filter` con una sola regla global y pasa los rellenos a opacos.
- **Refracción SVG** (`#lq-refraccion`): solo en Chromium, solo con nivel Completo y solo con el material Liquid.
- **Movimiento.** Con `prefers-reduced-motion`, «Animaciones no esenciales» apagado, o bajo automatización, no hay View Transitions ni clip-path. Las acciones del usuario nunca esperan a una animación: el DOM se actualiza en el mismo turno y la animación solo decora.
- **Imágenes del muro del perfil**: carga diferida (`lazy`) y fondo por `showPostImage`, sin tokens en URL.
- **Capa ambiental** (`#nx-ambiente`): fija y sin repintado por desplazamiento. Se apaga con «Luz de tu equipo: Desactivada», con «Iluminación» apagada o con `prefers-reduced-transparency`.

## Pendiente en dispositivo real

Antes de afirmar nada sobre fluidez hay que medir en el Galaxy S25+ (Chrome Android, PWA instalada) con depuración remota y la pestaña *Performance*:

1. Desplazamiento de Inicio y Comunidad con nivel Completo y con Ligero.
2. Apertura del menú, de la bandeja, de la ficha del partido y del visor de historias.
3. Teclado abierto en Comunidad y en Acceso.
4. Registrar los cuadros perdidos y el tiempo de GPU por cuadro, no solo el tiempo medio.

Hasta entonces, la única afirmación válida es la de arriba: **en un entorno emulado, sin GPU y con CPU 4× más lenta, no se observaron cuadros largos al desplazarse, y la primera carga en red lenta emulada es un 8,6 % más lenta que en Fase 5.**
