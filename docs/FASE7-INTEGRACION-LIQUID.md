# Fase 7 · Integración Liquid

La rama `nexo/fase7-integracion-liquid` parte de `e79ebe3`, última revisión de Claude en `nexo/fase6-liquid`. Esa revisión incorpora `4679d5a`, última revisión funcional de Fase 5 al comenzar la integración. El shell, las pantallas y las animaciones Liquid siguen siendo compartidos por todas las experiencias.

## Preview de integración

[Abrir el Preview autorizado](https://bot-apuestas-telegram-git-nexo-fase7-integraci-de7b58-ambarcake.vercel.app)

El destino es el proyecto Vercel **bot-apuestas-telegram** en **Preview**, con acceso de cuenta mediante Supabase Auth. `/api/web` con la operación `nexo_config` permite confirmar si el acceso está disponible. La consulta histórica exige el proyecto de Bitácora, su respaldo validado, la rama exacta, el SHA completo del despliegue, el alias de rama y sus credenciales. La clave nueva se guarda como secreto y su valor permanece fuera de Git.

| Variable | Configuración en Preview, rama `nexo/fase7-integracion-liquid` |
| --- | --- |
| `NEXO_V1_PREVIEW` | `1` |
| `NEXO_V1_HOST` | `bot-apuestas-telegram-git-nexo-fase7-integraci-de7b58-ambarcake.vercel.app`, sin protocolo |
| `NEXO_V1_COMMIT` | SHA completo del commit revisado que se redepliega |
| `NEXO_V1_BACKUP_SHA` | Huella validada del respaldo restaurado, tipo Sensitive |
| `NEXO_AUTH_KEY` | Clave publicable de Auth del proyecto bot-apuestas |
| `NEXO_V1_SERVICE_KEY` | Clave Secret dedicada, tipo Sensitive, solo en esta rama |
| `SUPABASE_URL` | URL del proyecto bot-apuestas |
| `SUPABASE_KEY`, `BOT_CLAVE` | Credenciales de compatibilidad para las RPC históricas del proyecto |
| `NEXO_FASE5_PERSONAL`, `NEXO_FASE5_AVISOS` | `1` |
| `NEXO_FASE5_PUBLICACIONES`, `NEXO_FASE5_COMENTARIOS`, `NEXO_FASE5_SOCIAL` | `1` |
| `NEXO_FASE7_EXPERIENCIA` | `1`, con la migración de preferencias ya aplicada |

Para configurar `NEXO_V1_SERVICE_KEY`, crear una clave **Secret** exclusiva en **Supabase → bot-apuestas → Project Settings → API Keys**. En **Vercel → bot-apuestas-telegram → Settings → Environment Variables**, guardar ese valor como **Sensitive**, entorno **Preview**, rama **nexo/fase7-integracion-liquid**. Redeplegar el SHA configurado y usar el alias de rama. El enlace inmutable de Vercel sirve para revisar el despliegue y carece de acceso histórico.

## Estado funcional y datos

Supabase bot-apuestas tiene aplicadas las migraciones de publicaciones, comentarios y Social. La identidad confirmada y vinculada de `luis` conserva exactamente sus 19 capacidades, incluidas las de autor y moderación. El formulario de registro público permanece cerrado. El alias social es una elección del titular. Tras guardarlo se habilita el compositor permanente si la cuenta tiene permiso.

Se conservan perfil, avatar, portada, privacidad, publicaciones permanentes, comentarios, respuestas, seguidores, solicitudes, búsqueda, guardados, bloqueos, reportes, moderación y avisos sociales. El archivo histórico de Comunidad y el visor de historias propias siguen disponibles. Las escrituras de historias, el registro de jugadas históricas y los escritores automáticos nuevos siguen fuera de los permisos de este Preview. La bandeja integra los avisos sociales con la lectura histórica y los cambios de estado se guardan por cuenta.

El corte visual confirmó las huellas y los conteos de 94 tablas preexistentes. Se conservaron Bitácora V1, las 12 tareas Cron, los datos históricos, los modelos, Melate, Progol y la personalización. La prueba real entre dos sesiones se revirtió antes de confirmar, por lo que la selección de experiencia queda en manos del titular.

## Reversión

Retirar `NEXO_V1_PREVIEW` únicamente de la rama de Fase 7 y redeplegar para suspender su acceso histórico. Para suspender solo la sincronización, retirar `NEXO_FASE7_EXPERIENCIA` y redeplegar el SHA autorizado. Los datos y la configuración local permanecen disponibles. El [procedimiento de transición social](TRANSICION-OPERATIVA.md) conserva la reversión operativa de sus capacidades.

[Experiencias](NEXO-EXPERIENCIAS.md) · [Preferencias](NEXO-PREFERENCIAS-VISUALES.md) · [Pruebas](PRUEBAS-FASE7.md)
