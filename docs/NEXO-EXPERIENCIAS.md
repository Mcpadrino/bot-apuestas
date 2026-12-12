# Experiencias Nexo

El selector se encuentra en **Perfil → Configuración → Personalización**. Cada tarjeta aplica la experiencia de inmediato. «Restaurar experiencia anterior» deshace el último cambio del selector. Las miniaturas usan la composición y los contrastes de cada experiencia. El tema propio está disponible en los estilos y presets históricos de la misma pantalla.

| Nombre | Identificador | Composición |
| --- | --- | --- |
| Nexo Liquid | `liquid` | Dirección definitiva de Claude con cristal, refracción compatible y luces graduables. Conserva sus tonos claro y oscuro. |
| Nexo Obsidian | `obsidian` | Grafito oscuro y reflejos discretos. Portada alta con fotografía y titular condensado sobre ella. La navegación conserva su filo menta. |
| Nexo Editorial | `nexo-editorial` | Foto a sangre y titular debajo, ancho y a ras del papel. Indicador color tinta, separadores editoriales y cristal claro. Su ID mantiene separado el preset histórico `editorial`. |
| Nexo Atmosphere | `atmosphere` | Portada inmersiva con ambiente de equipo, profundidad, cristales tintados e indicador cromático. Usa los colores del equipo favorito del perfil. |
| Estilos históricos | `propia` | Nexo Original, Libreta, Estadio, Estampas, Editorial histórico, Minimal, Neón, Retro, Mi equipo y Personalizado. |

## Arquitectura y compatibilidad

`app/experiencia.js` aplica `data-experiencia`, `data-material`, `data-tono`, `data-fx` y `data-ambiente` sobre el shell definitivo. `styles/experiencias.css` añade tokens y reglas de composición a `styles/liquid.css`. Inicio, Perfil, Comunidad, Deportes, Personalización, menú, bandeja e historias conservan sus componentes y sus contratos. Las fotografías mantienen sus colores originales. Las capas de legibilidad y la iluminación ambiental son independientes de la foto.

El selector preserva el preset, modo, colores, fondos, tipografía, esquinas, módulos y demás preferencias guardadas en `tema`. Obsidian y Nexo Editorial usan su tono de autor. Tu preferencia claro u oscuro se vuelve a aplicar cuando eliges una experiencia que la admite. Atmosphere usa el claro si lo eliges explícitamente y, en los demás casos, su ambiente oscuro. Libreta, Estampas y Estadio mantienen los tonos que les corresponden.

El material admite automático, cristal y superficies sólidas. Los niveles de luz son Desactivada, Sutil, Equilibrada e Inmersiva. Obsidian empieza en Sutil y Nexo Editorial en Desactivada. Liquid y Atmosphere heredan la intensidad del equipo cuando todavía no hay una selección. El nivel Ligero permite usar las cuatro experiencias con superficies opacas.

## Comparación visual

Las [capturas de Fase 7](capturas/fase7/experiencias/) usan los mismos datos ficticios y las mismas escenas de Inicio, Perfil, Comunidad, Menú, Deportes y Personalización. Las [referencias de Fase 6](capturas/fase6/propuestas/) muestran las direcciones originales y la [selección definitiva](capturas/fase6/despues/) documenta Liquid.

- Obsidian conserva la portada fotográfica oscura, la lectura de alto contraste y el filo menta. El perfil y el menú usan la estructura final de Claude.
- Nexo Editorial separa físicamente la imagen y el texto en Inicio. El papel, la tipografía ancha y los separadores aparecen también en Perfil y navegación.
- Atmosphere concentra el color del equipo en capas de luz, superficies flotantes y portadas. La fotografía informativa, los textos y las estadísticas conservan su tratamiento.
