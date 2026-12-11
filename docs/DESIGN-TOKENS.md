# Design tokens

Carga `telegram/styles/tokens.css` antes de `global.css`. Los nombres históricos se conservan porque los usan los renderers, los estilos alternativos y las preferencias guardadas.

| Capa | Variables y aplicación |
| --- | --- |
| Marca | `--brand-ink`, `--brand-on-ink`, `--brand-highlight`, `--brand-muted-on-ink`. Identidad de Nexo estable en el encabezado de Comunidad. |
| Tema | `--bg`, `--surface`, `--line`, `--fg`, `--muted`, `--font-display`, `--font-body`, `--font-mono`. Los estilos Libreta, Estadio y Estampas sobreescriben roles visuales en `global.css`. |
| Semántica | `--win`, `--win-bg`, `--loss`, `--loss-bg`, `--pend`, `--normal`. Ganancias y pérdidas mantienen sus roles aunque cambie el color del equipo. Usar texto e icono además del color. |
| Preferencias | `--accent`, `--accent-ink`, `--h1`–`--h3`, `--fav-logo`, `--fondo-fuerza`. Los datos siguen en `mi-tema` y la cuenta. Se aplican mediante `aplicarDiseno` y `aplicarTema`. |
| Componente | `--radius-panel` y variables locales de cada tarjeta. Reservar valores particulares para el componente que los usa. |

Los acentos personalizados y del equipo se ajustan en `app/theme.js` para mantener al menos 4.5:1 sobre fondo y superficie clásicos. El texto sobre ese acento se elige por relación de contraste. Las pruebas cubren colores extremos en claro y oscuro. Los fondos fotográficos, gráficos heredados y variantes necesitan una comprobación visual por separado. Mantener foco visible, texto legible y botones táctiles en pantallas estrechas.
