# Mapa de componentes

| Área | Entrada visible | Archivos y contrato |
| --- | --- | --- |
| Shell | Acceso, menú lateral, barra inferior | `telegram/index.html`, `styles/tokens.css`, `styles/global.css`, `app/main.js`, `app/navigation.js` |
| Inicio | Historias, partidos, equipo, noticias, actividad y preferencias de tarjetas | `app/home.js` ordena tarjetas y prioriza partidos. `app/main.js` renderiza. `/api/hoy`, `/api/noticias`, `/api/deportes`, `/api/web` suministran datos. |
| Deportes | Marcadores, equipos, fichas, noticias y tablas | `api/deportes.js`, `api/hoy.js`, `api/noticias.js`, `lib/espn.js` |
| Comunidad e historias | Feed, formulario, historia y visor de imágenes | `#v-comunidad`, `#hz-visor`, `#hz-nueva`; `app/post-images.js`, `api/img.js`, RPC `comunidad` |
| Perfil | Perfil propio, comunidad, editor, equipo, diseño, avisos | `#v-perfil`, `#pf`, `#v-equipo`, `#v-diseno`; `app/theme.js`, RPC `perfiles` y `mas` |
| Bitácora | Registro guiado/libre, historial, movimientos, exportación y análisis | `#v-bot`, `#v-normal`, `#v-reg`, `#v-resultados`, `#v-mate`; RPC `bot`, `extras`, `web`, `resultados` |
| Laboratorio | Melate, Progol, Gurú, duelo, archivo, simulaciones | `#v-laboratorio`, `api/melate.js`, `pronosticos.py`, `progol.py`, `laboratorio/evaluar.py` |
| Sesión, API y permisos | Login, registro, cierre | `app/session.js`, `app/api.js`, `api/web.js`, RPC `web`, `admin` |
| Avisos y administración | Bandeja, preferencias, invitaciones | `#v-avisos`, `#v-admin`, `api/automatizacion.js`, `lib/runtime.js`, `lib/push.js`, `sw.js` |
| Legado | Bot, juegos, mascota, Worlds, manuales | Persisten rutas y dependencias de datos. Las rutas de mascota y Worlds quedan fuera de la navegación activa. |

El estado histórico del cliente reside en `app/main.js`. Para extraer una función de UI, pasarle la API y los datos necesarios. Los IDs y los atributos de datos siguen siendo contratos entre HTML y el JavaScript.
