# Handoff para Nexo Liquid

**Estado de Fase 7.** Supabase bot-apuestas tiene aplicados los tramos de publicaciones, comentarios y Social. Los 19 permisos vigentes corresponden exclusivamente a `luis`. El nuevo Preview incorpora el compositor flotante para publicaciones permanentes cuando la cuenta tiene permiso, además de cuatro experiencias sobre el mismo shell. La sincronización visual usa una RPC privada para la cuenta y conserva los efectos locales por defecto. Consultar [Integración y Preview](FASE7-INTEGRACION-LIQUID.md), [Experiencias](NEXO-EXPERIENCIAS.md) y [Preferencias](NEXO-PREFERENCIAS-VISUALES.md).

El primer tramo de Fase 5 separa los permisos, la validación y la persistencia de los cambios personales en `telegram/lib/personal.js` y en el esquema privado de Nexo. `telegram/app/personal-settings.js` calcula el parche del tema. `telegram/app/main.js` coordina la sesión, el formulario existente y los estados de guardado. El shell de Fase 3 mantiene su identidad y los cinco destinos.

## Contratos para el diseño

- Conservar los IDs del formulario de perfil y el estado `capacidades_personales`, o ajustar conjuntamente los puntos de montaje. Los estados privados se determinan en la API y PostgreSQL.
- Conservar los controles `pf-cam-av`, `pf-cam-portada`, el recorte y el estado accesible `pf-medios-estado`. Cada control requiere su capacidad. Las fotos nuevas del propietario llegan mediante `perfil_ver`; la publicación del avatar a otras personas tendrá su propio contrato de visibilidad.
- Conservar `campana`, `campana-n`, `bj-leer` y `bj-estado`. La bandeja presenta el número devuelto por la API, la forma abreviada `99+` y el número completo en su etiqueta accesible. Mostrar «Marcar todo leído» en la transición solo cuando `permisos` lo autoriza. Mantener el historial visible al marcar y presentar cualquier error de guardado.
- Las publicaciones permanentes se montan desde `app/permanent-posts.js` en `#publicaciones-nexo`. El renderizador conserva texto plano, los permisos por acción y el cursor completo. Mantener «Solo yo» como selección inicial y los estados de lista vacía, conflicto al editar, carga y reintento. Los IDs `nx-posts-*` conectan el marcado a este módulo.
- `app/post-comments.js` monta comentarios y respuestas bajo cada publicación cuando el servidor anuncia la función. Conservar la apertura accesible del hilo, la carga diferida, los formularios independientes y el tratamiento del contenido como texto plano.
- `app/social.js` controla el perfil social, el cambio entre perfil propio y ajeno, búsqueda, listas y solicitudes, privacidad, bloqueo y la cola de moderación. La raíz es `#nx-social`, montada dentro de `#v-perfil`. `#nx-perfil-ajustes` conserva las acciones de cuenta y personalización. La tarjeta histórica `#nx-perfil-identidad` conserva la identidad, las fotos y el acceso a la edición propia.
- `#nx-social-reporte` es un diálogo compartido para perfiles, publicaciones y comentarios. Respetar su título accesible, el motivo obligatorio y los estados de envío, éxito y error. Los reportes requieren un permiso de usuario. Ocultar o restaurar requiere el permiso independiente de moderación.
- `#nx-posts-modo` alterna cronológico, personas que sigo y guardadas. El módulo conserva la paginación de cada consulta, y vuelve a cargar tras las operaciones que alteran la lista. Los perfiles privados distinguen solicitud pendiente, seguidores aceptados y ausencia de relación.
- Los resultados del feed y de guardadas siguen las reglas de acceso de PostgreSQL, incluidos bloqueos y moderación. La lista histórica de Comunidad, sus imágenes y sus perfiles se limitan al propietario en el Preview social. La consulta histórica de Bitácora V1 mantiene sus rutas y datos.
- La bandeja existente integra comentarios, respuestas, solicitudes y seguidores. Los IDs `social:<uuid>` se conservan como texto. Al marcar un aviso no se elimina su fila. Una solicitud abre su sección de Perfil. Los avisos de interacción pertenecen a la aplicación y quedan fuera del caché PWA.
- Mantener una entrada a los datos propios y otra a los ajustes. El próximo diseño puede promover la vista social a pantalla principal cuando existan las relaciones, publicaciones propias y controles de visibilidad.
- El objeto de tema y sus valores mantienen compatibilidad con los estilos existentes. Las futuras transparencias pueden mapearse a nuevos tokens de CSS. Un campo sincronizado adicional necesita validación y pruebas en cliente, API y base.
- Mantener la navegación y el destino activo durante transiciones y menús superpuestos. Las capas flotantes deben conservar foco, etiquetas accesibles y alternativas con movimiento reducido.
- Usar los componentes y variables de `NEXO-DESIGN-SYSTEM.md`. El feed futuro puede renderizar por módulos sobre datos normalizados, sin mover la validación ni la autorización al renderizador.
- Cada cambio del shell que introduzca módulos debe añadirlos al precaché del service worker y mantener la red como fuente de las solicitudes privadas.

Los detalles de permisos, campos y estados HTTP están en [Contratos sociales](CONTRATOS-SOCIALES.md). El rediseño Liquid se puede construir después sobre los contratos de perfil, feed y configuración sin cambiar de framework.

Volver a ejecutar `npm test` desde `telegram/` y `python -m unittest laboratorio.test_evaluar` desde la raíz. Las pruebas de Playwright cubren el perfil móvil, personalización, avisos, publicaciones, comentarios, búsqueda, solicitudes, guardados, reportes, bloqueo y actualización de PWA. PostgreSQL local comprueba permisos, visibilidad cruzada, lectura, moderación y reversión. En la base compartida solo están activos los siete permisos aprobados de la cuenta propietaria. Las nuevas funciones se prueban con cuentas ficticias hasta autorizar el corte.

## Estado tras Fase 6 (rama `nexo/fase6-liquid`)

La capa de presentación Liquid está implementada; el detalle está en `NEXO-LIQUID.md`. Puntos que afectan a quien siga:

- Estilos nuevos en `telegram/styles/liquid.css`, cargados tras `nexo.css`. Comportamiento del shell en `telegram/app/liquid.js`, que solo observa el estado publicado por `main.js` (`#sec-nombre`, `--nav-i`, atributos `hidden` y `aria-hidden` del menú). Ambos están en el precaché del Service Worker (ahora `nexo-shell-10`, con `experiencia.js`).
- Se conservan todos los IDs y contratos de esta lista. `#nx-perfil-identidad` y `#nx-social` siguen en `#v-perfil`; `#nx-perfil-ajustes` pasó a la pantalla `#v-configuracion` (detalle y resto de cambios en [HANDOFF-LIQUID-CODEX.md](HANDOFF-LIQUID-CODEX.md)).
- El menú (`#menu-items`) mantiene las filas como hijos directos para `pintarMenuFavs` y «Tu menú». Los destinos de la barra llevan la clase `.en-nav` y se ocultan con CSS; vuelven a mostrarse en Favoritos y al buscar. Hay grupos nuevos (`#grupo-admin` incluido) y la fila `#menu-actualizar`.
- La cabecera añade `#buscar-abrir` (abre el menú con `#menu-buscar` enfocado) y el titular `#nx-titular` (decorativo, `aria-hidden`). `#refrescar` sigue en el DOM con su handler; en pantallas táctiles se oculta visualmente hasta recibir foco y el gesto de jalar lo activa.
- `pintarPortada()` en `main.js` lleva la foto de la primera noticia con enlace e imagen HTTPS a `#ini-portada`; esa nota se excluye del módulo Noticias. Con Noticias oculto no hay foto.
- `cargarPerfil()` repinta la tarjeta de identidad al llegar el perfil cuando la vista es Perfil.
- No se añadió ningún campo de tema sincronizado. Las preferencias nuevas (experiencia Liquid, efectos, luz en 4 niveles) son locales; su sincronización queda propuesta en [HANDOFF-LIQUID-CODEX.md](HANDOFF-LIQUID-CODEX.md).
- Las transiciones entre destinos usan la View Transitions API solo con movimiento permitido y fuera de automatización (`navigator.webdriver`), para que las pruebas vean el DOM nuevo en el mismo turno.
