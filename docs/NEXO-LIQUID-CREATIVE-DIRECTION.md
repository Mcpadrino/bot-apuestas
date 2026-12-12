# Nexo Liquid · Dirección creativa (Fase 6, etapa A)

## Cómo se exploró

Hicimos una galería local con tres direcciones. Las tres usan **los mismos componentes reales de la app y los mismos datos de prueba**:

- servidor de fixtures `tests/visual/fixture-server.mjs`;
- usuario `luis_prueba` con su equipo «Halcones», que es ficticio;
- noticias, marcadores y publicaciones marcados como «de prueba».

Para cada dirección se inyecta la hoja `telegram/tests/visual/galeria/direcciones.css` y el atributo `data-direccion`, solo durante la captura. La hoja **no forma parte de la app** y el service worker no la sirve. Las capturas son renders reales de Chromium hechos con Playwright. No se generaron imágenes con IA.

```bash
cd telegram
node tests/visual/capturas.mjs ../docs/capturas/fase6/propuestas --anchos=390 --solo=cmp-inicio,cmp-perfil,cmp-menu \
     --formato=jpg --direccion=obsidian --sufijo=-obsidian     # idem editorial / atmosphere, y --anchos=1440
```

Para comparar con la situación de partida se usó «Antes · Fase 5»: las mismas escenas capturadas desde `origin/nexo/fase5-social`, en un worktree temporal. Están en `docs/capturas/fase6/antes`.

| Pantalla | Antes · Fase 5 | A · Obsidian | B · Editorial Liquid | C · Atmosphere |
|---|---|---|---|---|
| Inicio 390 | `antes/cmp-inicio-390.jpg` | `propuestas/cmp-inicio-obsidian-390.jpg` | `propuestas/cmp-inicio-editorial-390.jpg` | `propuestas/cmp-inicio-atmosphere-390.jpg` |
| Perfil 390 | `antes/cmp-perfil-390.jpg` | `…-perfil-obsidian-390.jpg` | `…-perfil-editorial-390.jpg` | `…-perfil-atmosphere-390.jpg` |
| Menú 390 | `antes/cmp-menu-390.jpg` | `…-menu-obsidian-390.jpg` | `…-menu-editorial-390.jpg` | `…-menu-atmosphere-390.jpg` |
| Inicio 1440 | `antes/cmp-inicio-1440.jpg` | `…-inicio-obsidian-1440.jpg` | `…-inicio-editorial-1440.jpg` | `…-inicio-atmosphere-1440.jpg` |

## Las tres direcciones

**A · Nexo Obsidian.**
- Fondo casi negro (#06080D) con superficies muy profundas.
- Cristal ahumado con poca saturación y reflejos discretos.
- Titular de portada enorme en Barlow Condensed, con interlineado .84.
- La pestaña activa se marca con un subrayado de luz menta.
- La luz ambiental baja a 14 %.
- *Fuerte:* se ve premium y deportiva a la vez; los marcadores y las fotos destacan sobre el negro.
- *Débil:* sin personalización puede resultar sobria, y en modo claro no ofrece nada propio.

**B · Nexo Editorial Liquid.**
- Papel cálido (#F6F4EF) y la foto a sangre arriba.
- El titular va debajo de la foto, en Archivo al 125 % de anchura, como en una revista.
- Cada sección se abre con un filete negro.
- La pestaña activa es una píldora de tinta.
- *Fuerte:* es la más elegante en claro y la que mejor se lee con mucha luz.
- *Débil:* pierde la sensación de estadio y de noche de partido. El cristal claro sobre papel apenas se percibe, así que lo «Liquid» casi desaparece. En escritorio queda como una web de noticias.

**C · Nexo Atmosphere.**
- Los colores del club tiñen el fondo, los cristales y la portada; la foto se ve en duotono con el club.
- La luz ambiental está al 100 % y el indicador lleva un degradado del equipo.
- *Fuerte:* es la que más personalidad tiene; cada afición tendría su propia app.
- *Débil:* con clubes saturados (azul, rojo) el contenido deja de verse sólido y baja el contraste de textos secundarios. Además rompe la regla «contenido sólido, controles de cristal»: todo queda teñido, lo que se acerca a lo que el encargo prohíbe como «gradientes indiscriminados». La identidad Nexo se diluye.

## Comparación

Puntuación de 1 a 5, tras revisar las capturas a 390 y 1440 px.

| Criterio | A · Obsidian | B · Editorial | C · Atmosphere |
|---|---|---|---|
| Originalidad | 4 | 3 | 5 |
| Sensación premium | **5** | 4 | 3 |
| Legibilidad | **5** | **5** | 3 |
| Identidad deportiva | **5** | 3 | 4 |
| Rendimiento (capas, desenfoques, mezcla) | **5** | **5** | 3 (fondo animado por color, blend en la foto) |
| Coherencia con «contenido sólido / controles cristal» | **5** | 4 | 2 |
| Facilidad de implementación sobre los tokens actuales | **5** | 4 | 4 |
| **Total** | **34** | 28 | 24 |

## Decisión

**Nexo Liquid toma Obsidian como base, Editorial como su modo claro y la luz de Atmosphere como capa graduable.** Esto amplía un poco la preferencia inicial del propietario («Obsidian + Atmosphere»): la galería mostró que Obsidian no tiene respuesta en claro y que Editorial sí la tiene.

1. **Oscuro = Obsidian.**
   - Grafito profundo, cristal ahumado y una tipografía de titular más expresiva.
   - El indicador de la navegación es una pastilla de cristal con un filo de luz menta: la marca Nexo se mantiene con cualquier equipo.
2. **Claro = Editorial.**
   - Papel cálido, filete de tinta en los títulos de sección y una píldora de tinta como indicador.
   - Cristal blanco de baja saturación.
3. **Luz del equipo = Atmosphere, pero solo en la atmósfera y en los cristales.**
   - El color del club entra en la luz ambiental de fondo y, desde la intensidad «Equilibrada», también tiñe ligeramente el relleno de los controles de cristal.
   - **Nunca** tiñe textos, tarjetas de contenido, marcadores ni fotos. No hay duotono.
   - Se gradúa en cuatro niveles (Desactivada · Sutil · Equilibrada · Inmersiva). Con «Inmersiva», un equipo rojo (por ejemplo Guadalajara) da reflejos rojos en el cristal y en el fondo oscuro, pero el contenido sigue sólido.
4. **Materiales por estilo.**
   - Cada estilo existente (Original, Libreta, Estadio, Estampas, Editorial, Minimal, Neón, Retro, Mi equipo, Personalizado) recibe su propio material, en lugar del mismo cristal en todos (ver `NEXO-LIQUID-DESIGN-SYSTEM.md`).
   - «Nexo Liquid» se añade como estilo principal para cuentas nuevas.

### Lo que se descartó y por qué

- **Duotono de la foto con colores del club (C).** Falsea las fotos de noticias y no siempre llega al contraste AA del texto blanco.
- **Fondo de página teñido por el club (C).** El contenido deja de ser sólido y los colores saturados cansan en pantallas OLED.
- **Foto arriba y titular debajo en móvil (B).** Se pierde la portada inmersiva y en móvil empuja los marcadores fuera de la primera pantalla. Se conserva como composición de *noticia destacada* en el feed, no como portada.
- **Titulares en mayúsculas en todas las secciones (A).** A tamaño de sección gritan demasiado. Las mayúsculas quedan reservadas para el saludo de portada, los nombres de equipo y el perfil.
