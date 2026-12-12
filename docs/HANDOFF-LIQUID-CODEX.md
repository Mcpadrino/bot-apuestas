# Handoff · Nexo Liquid (Fase 6) → Codex

- **Rama:** `nexo/fase6-liquid`, creada desde `origin/nexo/fase5-social` (`4679d5a`).
- **No se tocó:** `main`, `v2-bitacora-social`, `nexo/fase5-social` ni la etiqueta `archivo/bitacora-v1`.
- **Sin PR ni fusión.**
- **Alcance:** capa de presentación y preferencias visuales locales.

Este documento lista lo que cambió, lo que se conservó, lo que necesita backend y lo que Codex debe autorizar antes de conectar este Preview a datos.

Documentos de detalle:

- [NEXO-LIQUID.md](NEXO-LIQUID.md): base del shell y tokens.
- [NEXO-LIQUID-DESIGN-SYSTEM.md](NEXO-LIQUID-DESIGN-SYSTEM.md): materiales, efectos, luz, componentes y movimiento.
- [NEXO-LIQUID-CREATIVE-DIRECTION.md](NEXO-LIQUID-CREATIVE-DIRECTION.md): tres direcciones y decisión.
- [NEXO-LIQUID-PERFORMANCE.md](NEXO-LIQUID-PERFORMANCE.md): medición emulada antes y después.
- Capturas: `docs/capturas/fase6/` con `antes/` (Fase 5), `propuestas/` (3 direcciones) y `despues/` (Liquid).

## 1. Qué NO se modificó

| Área | Estado |
| --- | --- |
| Supabase Auth, sesión, registro y recuperación | Sin cambios. Acceso solo cambia de presentación; no hay funciones de autenticación nuevas |
| Contratos API (`/api/*`, `lib/*.js`), RPC, RLS, funciones SQL y tablas | Sin cambios. No hay archivos de `lib/`, `api/` ni `supabase/` en el diff |
| Contrato de tema (`lib/personal.js`) | Sin cambios. Las preferencias nuevas **no** se envían en `tema` (§4) |
| Permisos y banderas `NEXO_FASE5_*` | Sin cambios. Las funciones sociales siguen dependiendo de `perfil.social` y de los permisos del servidor |
| Seguridad de imágenes | Sin cambios. Todas las imágenes de publicaciones e historias pasan por `showPostImage` (`post-images.js`), sin tokens en URL |
| Contenido de usuarios | Se inserta con `textContent` o nodos; no hay `innerHTML` con texto de usuarios |
| Cálculos de Bitácora, modelos del Laboratorio, Melate y Progol | Sin cambios de lógica; solo presentación. Melate y Progol siguen en el menú y en el Laboratorio |
| Automatizaciones, workflows y configuración de Vercel | Sin cambios. No se tocaron variables de entorno |
| Base de datos de V1 / cafetería | No se accedió |
| Protecciones del Preview | Intactas: el Preview de esta rama **no** tiene backend privado (§8) |

## 2. Archivos modificados

| Archivo | Cambio |
| --- | --- |
| `telegram/styles/liquid.css` | **Nuevo.** Tokens y materiales; §15 materiales, efectos y luz; §16 Perfil y Configuración; §17 Comunidad e historias; §18 menús y avisos; §19 Acceso; §20 Laboratorio; §21 ajustes a 320 px |
| `telegram/app/liquid.js` | **Nuevo.** Cabecera que se compacta, indicador líquido, búsqueda del menú, refracción y `transition()` (View Transitions con alternativa) |
| `telegram/app/experiencia.js` | **Nuevo.** Experiencia Nexo Liquid, material por estilo, niveles de efectos y luz del equipo. Solo `localStorage` |
| `telegram/app/main.js` | Perfil social directo, `pintarConfiguracion()`, pestañas espejo, tipos de publicación, compositor en hoja, visor de foto y de historia conectados, ficha desde el marcador, bandeja agrupada con filtros, bienvenida tras entrar y controles de Personalización |
| `telegram/app/navigation.js` | `configuracion` añadido a `GROUPS.perfil` |
| `telegram/index.html` | Estructura de Perfil, `#v-configuracion`, Personalización (efectos y luz), compositor flotante, filtros de avisos y esquema del Laboratorio |
| `telegram/sw.js` | `CACHE = "nexo-shell-10"`; `/app/experiencia.js` y `/app/liquid.js` en `BASICOS` |
| `telegram/tests/nexo.test.js` | Actualizado (no eliminado). Los flujos de Personalización, Avisos y Cerrar sesión entran ahora por `#pf-config-abrir` |
| `telegram/tests/visual/capturas.mjs` | Escenas Liquid, efectos, luz, Configuración, perfil ajeno, compositor y teclado en Acceso |
| `telegram/tests/visual/accesibilidad.mjs` | Añade `configuracion` a las vistas auditadas |
| `telegram/tests/visual/rendimiento.mjs` | **Nuevo.** Medición emulada |
| `telegram/tests/visual/galeria/direcciones.css` | **Nuevo.** Solo para la galería creativa; no lo carga la app |
| `docs/*` | Documentos de esta fase y estado añadido en `HANDOFF-NEXO-LIQUID.md` |

## 3. Contratos del frontend conservados y cambios de estructura

**Ningún ID existente se eliminó** (verificado con un diff de `id="…"` contra Fase 5). Los cambios de lugar son:

- **`#nx-perfil-ajustes` pasa de `#v-perfil` a `#v-configuracion`.** Ya no es un `<details>`: ahora es `div#nx-perfil-ajustes.cf`. Dentro siguen `#diseno`, `#avisos`, `#equipo`, `#nexo-cambiar` y `#perfil-salir`, con sus handlers. Se eliminó la línea que hacía `$("nx-perfil-ajustes").open = false`.
- **`#nx-perfil-identidad` pierde la clase `pf-tarjeta`** y gana `pf-cab`. Mantiene `#perfil-abrir` («Editar perfil»).
- **`#v-perfil` sigue conteniendo `#nx-perfil-identidad` y `#nx-social`**, en ese orden. `#nx-social-*` (de `social.js`) no se tocó.
- **`<select id="nx-social-modo">` sigue siendo la fuente de verdad.** `#pf-pestanas` crea botones que copian sus `<option>`, asignan `value` y disparan `change`. La etiqueta del select queda oculta (`.pf-espejo`, `aria-hidden`, `tabIndex = -1`). Un `MutationObserver` replica su atributo `hidden`. Si `social.js` cambia las opciones, las pestañas las siguen.
- **`#nx-social-privacidad`** sigue en el DOM; se muestra al pulsar «Privacidad» en Configuración.

**IDs nuevos:**

- Configuración: `v-configuracion`, `pf-config-abrir`, `cf-editar`, `cf-privacidad`, `cf-bloqueados`, `cf-cantidades`, `cf-t-cuenta`, `cf-t-app`, `cf-t-priv`, `cf-t-sesion`.
- Perfil: `pf-tj-portada`, `pf-tj-av`, `pf-tj-nom`, `pf-tj-frase`, `pf-tj-eq`, `pf-tj-bio`, `pf-tj-cifras`, `pf-tj-nota`, `pf-tj-actividad`, `pf-tj-historias`, `pf-tj-muro`, `pf-tj-muro-t`, `pf-pestanas`.
- Personalización: `ds-fx`, `ds-fx-ajustes`, `ds-fx-nota`, `ds-ambiente`, `ds-ambiente-nota`.
- Comunidad y avisos: `pub-flotante`, `pub-cerrar`, `bj-filtros`.
- Shell (primera parte de Fase 6): `nx-ambiente`, `lq-refraccion`, `nx-titular*`, `buscar-abrir`, `menu-buscar`, `menu-actualizar`, `grupo-admin` e `ini-portada*`.

**Ruta nueva:** `#configuracion`. Está en `SECCIONES`, `GROUPS.perfil`, `SEC_ICONO` y `NOMBRE_NEXO`. Se llamó así porque `#ajustes` ya es un elemento (los ajustes del bot).

**Atributos nuevos:**

- En `<html>`: `data-material`, `data-tono`, `data-fx`, `data-ambiente` y las clases `fx-sin-*`.
- En el feed: `.msg[data-tipo]`.
- En la bandeja: `.bj-item[data-grupo]` y `#bj-filtros [data-f]`.
- En el menú: `[data-v="configuracion"]`.

**Tipos de publicación** (`tipoPublicacion()` en `main.js`): se **infieren en el cliente**, en este orden:

1. jugada, si la publicación tiene apuesta;
2. foto;
3. noticia, si tiene enlace;
4. análisis, si tiene más de 220 caracteres;
5. opinión.

No se envía ni se guarda nada.

## 4. Cambios de backend necesarios (no realizados)

Nada de esto se implementó en el servidor. Para no alterar contratos, cada punto queda local o inferido hasta que Codex decida:

1. **Sincronizar la experiencia visual.** La clave local `nexo-experiencia` (versión 1) guarda `{ v, experiencia: "liquid"|"propia", origen: "auto"|"usuario", nivel: "ligero"|"equilibrado"|"completo"|"medida", fx: { transparencia, desenfoque, animaciones, iluminacion }, ambiente: "off"|"sutil"|"equilibrada"|"inmersiva"|null }`. Para que viaje entre dispositivos, `lib/personal.js` tendría que aceptar un objeto `experiencia` validado con esa forma, o un campo aparte en el perfil. Hoy cada dispositivo tiene la suya.
2. **Luz del equipo en 4 niveles.** El servidor solo acepta `intensidad: poco|mucho`. En el cliente se traduce poco → Equilibrada y mucho → Inmersiva, y la elección de 4 niveles es local. Opciones: ampliar el enum, o guardar `ambiente` dentro del punto 1.
3. **Preset «liquid».** El servidor no acepta `preset: "liquid"`. Elegir Nexo Liquid guarda un tema válido (`estilo: clasico`, `preset: original`, acento nulo, `modo: auto`, `fondo: ninguno`) y marca `experiencia: liquid` en local. En otro dispositivo se verá «Original» hasta que se resuelva el punto 1 o se admita el preset.
4. **Tipo de publicación** (opcional). Un campo `tipo` en publicaciones permitiría que el autor lo elija y filtrar el feed por tipo. Hoy se infiere (§3).
5. **Gestión de cuenta.** El backend no tiene eliminación ni exportación de cuenta, así que Configuración **no** las ofrece. No hay botones falsos ni funciones deshabilitadas presentadas como operativas.
6. **Cifras del perfil ajeno.** El perfil propio muestra apuestas cerradas, % acertadas y racha, calculadas en el cliente con datos propios y **sin cantidades de dinero**. Para mostrar estadísticas autorizadas de otra persona hace falta un campo explícito en `perfil_ver`, controlado por su dueño. Hoy no se muestra ninguna cifra ajena.

**Migración de usuarios existentes.** `decidirExperiencia()` solo asigna Nexo Liquid si **no** hay `mi-tema` local. Si luego llega del servidor un tema con estilo o preset explícito y la experiencia era automática, `ajustarConPerfil()` pasa a `propia`. Así nadie que ya usaba la app pierde su estilo.

## 5. Pruebas

| Prueba | Resultado | Entorno |
| --- | --- | --- |
| `npm ci` + `npm test` (`telegram/`) | 27 / 27 | Chromium local con datos de prueba (`PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium`) |
| `python -m unittest laboratorio.test_evaluar` (raíz) | OK (2 pruebas) | Python 3 |
| `node tests/visual/accesibilidad.mjs` | Sin hallazgos (12 vistas, incluida Configuración) | Emulado, 390 px |
| `node tests/visual/capturas.mjs` en 320, 390, 430, 768 y 1440 px | Sin errores de página ni desbordes | Emulado |
| `node tests/visual/rendimiento.mjs` | Ver [NEXO-LIQUID-PERFORMANCE.md](NEXO-LIQUID-PERFORMANCE.md) | **Emulado**, sin GPU |

- **No se eliminó ninguna prueba.** `tests/nexo.test.js` solo cambió la ruta de navegación hacia Personalización, Avisos y Cerrar sesión (ahora a través del engranaje del perfil).
- **No hubo pruebas en dispositivo real.** Nada aquí afirma fluidez en el Galaxy S25+.

## 6. Limitaciones conocidas

- Las preferencias Liquid (experiencia, efectos y luz) son **por dispositivo** (§4.1).
- Los tipos de publicación son inferidos y pueden equivocarse (por ejemplo, un texto largo sin análisis aparecerá como «análisis»).
- La refracción SVG de la cápsula solo existe en Chromium. Safari y Firefox usan el cristal sin refracción.
- Las View Transitions con nombre (foto → visor) requieren un navegador compatible; en los demás, el cambio es inmediato.
- Con el teclado abierto en Acceso, la portada se pliega mediante `:has()`. En navegadores sin `:has()` (muy antiguos) no se pliega, pero el formulario sigue usable.
- En el Preview de esta rama no se puede iniciar sesión (§8). Todas las capturas usan **datos de prueba claramente identificados** («Foto de prueba», «Publicación de prueba», «Jugador Ficticio»…).

## 7. Compatibilidad y riesgos

- **Navegadores.** Chrome Android y escritorio (completo, con refracción), Safari iOS 16.4+ (cristal con `-webkit-backdrop-filter`) y Firefox (cristal sin refracción). Sin `backdrop-filter`, los rellenos pasan a opacos.
- **Preferencias del sistema.** `prefers-reduced-motion`, `prefers-reduced-transparency` y `forced-colors` están cubiertas.
- **Service Worker.** Subir `CACHE` a `nexo-shell-10` hace que los clientes instalados descarguen el shell nuevo una vez. `pwa-update.js` (de Codex) avisa de la actualización como siempre.
- **Riesgo 1, `#nx-perfil-ajustes` fuera de `#v-perfil`.** Si algún código futuro asume que vive en Perfil, fallará. Ya no es `<details>`.
- **Riesgo 2, pestañas espejo.** Si `social.js` reemplazara el `<select>` en lugar de modificarlo, hay que volver a llamar a la función que construye `#pf-pestanas`.
- **Riesgo 3, rendimiento en gama baja.** El nivel inicial baja a Equilibrado en dispositivos con poca memoria o pocos núcleos, pero no se ha medido en hardware real.
- **Riesgo 4, coste de primera carga.** Unos +31 KB comprimidos (CSS sobre todo). Es aceptable, pero conviene vigilarlo si se añade más estilo.

## 8. Preview y activación de datos reales

**Estado actual.**

- Vercel crea automáticamente el Preview de `nexo/fase6-liquid` en el proyecto `bot-apuestas-telegram`, con target **Preview** y nunca Production.
- Alias de rama: `bot-apuestas-telegram-git-nexo-fase6-liquid-ambarcake.vercel.app`.
- Las variables `NEXO_*` y Supabase del Preview están limitadas a la rama de Fase 5, así que **este Preview no tiene backend privado**: se abre, muestra marcadores públicos y no permite iniciar sesión. Es el comportamiento correcto y no se ha alterado.

**Para conectarlo a datos, Codex debe autorizar explícitamente:**

1. **Rama:** `nexo/fase6-liquid`.
2. **SHA:** el commit concreto que se revisó (el último de la rama en el momento de la autorización, listado en la entrega).
3. **Dominio:** el alias de rama anterior. Si se usa Supabase Auth, debe añadirse a **Authentication → URL Configuration** del proyecto aislado (`nexo-beta`), nunca al histórico.
4. **Backend:** las variables de [CONFIGURACION-PREVIEW.md](CONFIGURACION-PREVIEW.md) limitadas a `nexo/fase6-liquid`, con **credenciales propias de este Preview**, sin reutilizar sin revisión las de Fase 5. `NEXO_ISOLATED_PREVIEW=1` se activa solo al final.
5. **Banderas sociales:** `NEXO_FASE5_*` según los permisos que Codex quiera habilitar en esta rama.

Mientras eso no ocurra, no se debe conectar este Preview a la base de producción ni a tablas históricas.

## 9. Siguientes pasos sugeridos

1. Revisar las capturas de `docs/capturas/fase6/` (antes, propuestas y después) y el Preview sin sesión.
2. Decidir los puntos 1 a 3 de §4 (sincronizar la experiencia) para que Nexo Liquid viaje entre dispositivos.
3. Autorizar un Preview con backend aislado para esta rama (§8) y repetir `npm test` contra él.
4. Medir en el Galaxy S25+ siguiendo «Pendiente en dispositivo real» de [NEXO-LIQUID-PERFORMANCE.md](NEXO-LIQUID-PERFORMANCE.md).
5. Valorar un campo `tipo` de publicación y estadísticas ajenas autorizadas por su dueño.
