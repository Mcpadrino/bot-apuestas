# Dependencia de fotos del PR #13

El PR #13 retira el requisito de habilitar invitados para leer el adjunto de una publicación desde una sesión histórica autorizada. La API conserva los controles de rama, SHA, host, sesión y caché privada. En PostgreSQL, la autorización de contenido sigue en `privado.social_visible`.

La Beta actual carece de la columna de foto y de la operación `foto` en `nexo_fase5_publicaciones`. Ambas aparecen en la migración `20261213163000_nexo_fase8_beta_social.sql`, que también modifica rutas de identidad y permisos. El PR #13 solo puede verificar la lectura con una copia que tenga ese esquema. Su despliegue aislado no recupera imágenes ausentes. La carga de fotos y Storage quedan fuera del PR.

Antes de integrar el arreglo para uso real, revisar si las partes necesarias de lectura pueden separarse de las decisiones nuevas de identidad. Cotejar ACL y filas de la migración elegida en una copia restaurada, comprobar una foto autorizada y otra invisible y probar la denegación por bloqueo. La migración debe preceder al código en el corte autorizado. Mantener cerrado el alta general. Este trabajo no condiciona la publicación de Auth del PR #12.
