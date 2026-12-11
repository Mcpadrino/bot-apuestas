# Arquitectura de Nexo

Nexo corre como una PWA estática en `telegram/`, con Functions de Vercel y PostgreSQL detrás de las RPC de Supabase. El navegador nunca necesita la credencial de servidor. La identidad web conserva el identificador histórico de cada usuario. Los destinos principales son Inicio, Deportes, Comunidad, Bitácora y Perfil. Laboratorio se abre desde Deportes y el menú lateral.

```mermaid
flowchart LR
  P["PWA Nexo"] --> W["API web e imágenes"]
  P --> D["Deportes, noticias y Laboratorio"]
  W --> S["Supabase: sesión, datos y RPC"]
  D --> E["ESPN, Lotería y otras fuentes"]
  D --> S
  S --> C["pg_cron y GitHub Actions"]
  C --> T["Integración Telegram heredada"]
  J["API de automatización Nexo"] --> Wp["Servicio Web Push"]
  T --> Wp
  Wp --> S
  Wp --> P
```

La primera entrega conserva JavaScript nativo y módulos ES. Extrae estilos y separa navegación, cliente HTTP, sesión, imágenes, reglas de Inicio y funciones de color. El arranque y las funciones DOM acopladas permanecen en `app/main.js`. Este corte separa puntos de cambio sin añadir compilación, varias copias del estado ni un segundo sistema de rutas. La mezcla de DOM, texto y llamadas se reducirá por feature, empezando por comunidad y datos deportivos. TypeScript con `checkJs` o tipos de contrato es el siguiente paso si crece la superficie de API. Se evaluará Vite y un framework cuando existan componentes independientes, mediciones de tamaño y una prueba de paridad.

## Navegación y latencia

Se conservan hashes históricos como `#hoy`, `#resultados`, `#melate` y `#progol`. Los alias `#deportes` y `#bitacora` resuelven esos mismos destinos. Subrutas activan el destino principal. Los componentes compartidos siguen atendiendo gestos, links de notificaciones y el destino de compartir del sistema operativo. Inicio prioriza partidos en vivo o del equipo favorito, noticias e historias. El resumen de apuestas está disponible en Editar inicio.

El cliente deduplica lecturas concurrentes del mismo cuerpo de solicitud y cachea respuestas públicas deportivas por URL con TTL. Las imágenes privadas se cargan cerca del área visible, por Fetch con Authorization, y se crean como object URLs de memoria. La PWA guarda el shell y deja las API fuera de Cache Storage. Los recursos públicos se consultan con los mismos endpoints de V2.

## Contratos y transición

- `POST /api/web` recibe `{op, token, datos}`. Login usa `usuario` y `pass` al nivel raíz. Registro recibe invitación en `datos`. La API resuelve el usuario internamente antes de ejecutar acciones privadas.
- `GET /api/img?id=` acepta el bearer en `Authorization`. Devuelve bytes JPEG, PNG o WebP con `no-store`. La ruta V2 ya no acepta un token en la URL.
- `POST /api/automatizacion` con `{op:"resumen_push"}` y cabecera `x-nexo-job-key` llama el mismo servicio de resúmenes por Web Push. El cron histórico conserva su destino hasta que se configure y pruebe este endpoint con suscripciones aisladas. El proceso puede usar Telegram si está configurado y el usuario lo eligió.
- `NEXO_ADMIN_ID` admite un identificador interno de administrador web y cae a `TELEGRAM_CHAT_ID` en instalaciones existentes. Los scripts restantes continúan usando el transporte histórico. `NEXO_JOB_KEY` configura la nueva ruta y se mantiene fuera del cliente.
- Vercel Preview bloquea web privada, imágenes de publicaciones, automatización, webhook y operaciones Melate/Progol respaldadas por Supabase. Para habilitarlas se requiere `NEXO_ISOLATED_PREVIEW=1` junto con credenciales de prueba, VAPID de prueba y URLs del entorno aislado. No habilitar este modo en un Preview que herede credenciales de producción.

## Datos de terceros

The Odds API contabiliza créditos según los recursos solicitados. El escáner lee el presupuesto y envía consultas por liga y mercado. Verificar los encabezados de uso y el plan de la cuenta antes de ampliar cobertura. Mantener la clave en servidor. Sus términos permiten integrar datos con condiciones y restringen redistribuirlos como fuente de datos autónoma. [Términos de The Odds API](https://the-odds-api.com/terms-and-conditions.html) · [Consumo de créditos](https://the-odds-api.com/liveapi/guides/v4/)

Las URLs de ESPN usadas en el código son interfaces del sitio sin un contrato de servicio documentado en el repositorio. Los términos de Disney incluyen productos de ESPN y establecen restricciones sobre uso y extracción. Antes de un lanzamiento público, comprobar territorio, términos específicos, autorización de extracción y visualización de marcadores, escudos, imágenes y titulares. Aplicar la misma revisión a imágenes de Wikipedia, Lotería y las fuentes de Progol. [Términos de Disney aplicables a productos de ESPN](https://disneytermsofuse.com/english/)
