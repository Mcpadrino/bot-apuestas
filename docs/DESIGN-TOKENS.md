# Design tokens

Carga `telegram/styles/tokens.css` antes de `global.css` y `nexo.css`. La referencia completa del sistema (marca, paleta, tipografía, componentes, movimiento y accesibilidad) está en `docs/NEXO-DESIGN-SYSTEM.md`. Los nombres históricos se conservan porque los usan los renderers, los estilos alternativos y las preferencias guardadas.

| Capa | Variables y aplicación |
| --- | --- |
| Marca | `--brand-ink`, `--brand-on-ink`, `--brand-highlight`, `--brand-muted-on-ink`. Identidad de Nexo estable en el encabezado de Comunidad. |
| Tema | `--bg`, `--surface`, `--line`, `--fg`, `--muted`, `--font-display`, `--font-body`, `--font-mono`. Los estilos Libreta, Estadio y Estampas sobreescriben roles visuales en `global.css`. |
| Semántica | `--win`, `--win-bg`, `--loss`, `--loss-bg`, `--pend`, `--normal`. Ganancias y pérdidas mantienen sus roles aunque cambie el color del equipo. Usar texto e icono además del color. |
| Preferencias | `--accent`, `--accent-ink`, `--h1`–`--h3`, `--fav-logo`, `--fondo-fuerza`. Los datos siguen en `mi-tema` y la cuenta. Se aplican mediante `aplicarDiseno` y `aplicarTema`. |
| Marca Nexo (fase 3) | `--nx-ink`, `--nx-graphite`, `--nx-slate`, `--nx-mist`, `--nx-cloud`, `--nx-mint`, `--nx-mint-deep`, `--nx-blue`, `--nx-orange`, `--nx-red`, `--nx-amber`. Escala `--t-2xs`…`--t-3xl`, espacio `--s-1`…`--s-8`, radios `--r-*`, `--skew`, `--dur-*`, `--ease-out`, `--surface-2`, `--line-strong`, `--faint`, `--live`, `--info`, `--focus`. |
| Componente | `--radius-panel` y variables locales de cada tarjeta. Reservar valores particulares para el componente que los usa. |

Los acentos personalizados y del equipo se ajustan en `app/theme.js` para mantener al menos 4.5:1 sobre los fondos y superficies de Nexo y los de V1/V2. El texto sobre ese acento se elige por relación de contraste. Las pruebas cubren colores extremos en claro y oscuro. Los fondos fotográficos, gráficos heredados y variantes necesitan una comprobación visual por separado. Mantener foco visible, texto legible y botones táctiles en pantallas estrechas.
