# Nexo Beta

El [Preview permanente de Nexo Beta](https://bot-apuestas-telegram-git-nexo-beta-ambarcake.vercel.app) corresponde a `nexo/beta` en el proyecto `bot-apuestas-telegram` de Vercel. Usa la identidad existente de Supabase Auth y los permisos individuales en el proyecto Supabase `bot-apuestas`. El registro público sigue cerrado. Las cuatro experiencias y los estilos históricos comparten la cuenta y sus preferencias.

## Configuración única

1. Abre **Supabase → bot-apuestas → Project Settings → API Keys**. Crea una **Secret key** dedicada a Nexo Beta y copia el valor desde Supabase.
2. En [Vercel → Settings → Environment Variables](https://vercel.com/ambarcake/bot-apuestas-telegram/settings/environment-variables), agrega `NEXO_V1_SERVICE_KEY` con tipo **Sensitive**, entorno **Preview** y la rama **`nexo/beta`**. Guarda el valor directamente en Vercel.
3. Publica la versión autorizada con una compilación nueva. Vercel toma una copia de las variables para cada despliegue cuando lo crea. Entra desde el alias estable con el correo y la contraseña de siempre.

En la misma rama están `SUPABASE_URL`, `NEXO_AUTH_KEY`, `NEXO_V1_BACKUP_SHA`, `NEXO_V1_PREVIEW`, `NEXO_V1_HOST`, `NEXO_V1_COMMIT`, `NEXO_FASE5_PERSONAL`, `NEXO_FASE5_AVISOS`, `NEXO_FASE5_PUBLICACIONES`, `NEXO_FASE5_COMENTARIOS`, `NEXO_FASE5_SOCIAL` y `NEXO_FASE7_EXPERIENCIA`. `NEXO_V1_COMMIT` contiene el SHA completo de la versión que autoriza el servidor. `SUPABASE_KEY` y `BOT_CLAVE` conservan su alcance heredado. Los permisos de la cuenta siguen en Supabase.

El servidor comprueba el entorno Preview, la rama exacta, el SHA de Git, el alias canónico de la rama, el host de la petición, la huella del respaldo y el proyecto Supabase. El alias inmutable de cada compilación sirve para inspección. Las sesiones, el acceso a imágenes y las operaciones de datos conservan sus comprobaciones de autorización.

## Integrar otra fase

1. Crea la rama de trabajo de Codex o Claude desde `nexo/beta`. Abre un pull request (PR) hacia `nexo/beta`. GitHub Actions ejecuta `Pruebas Nexo Beta` sobre los cambios propuestos con permisos de lectura. Las pruebas cubren API, Chromium, PostgreSQL aislado y Laboratorio.
2. Revisa los cambios y resuelve las conversaciones antes de integrar. Revisa especialmente modificaciones a flujos de trabajo, configuración del despliegue, autenticación y manejo de credenciales. La regla de GitHub exige PR, comprobación de Actions actualizada y conversaciones resueltas, y bloquea los pushes forzados y el borrado de la rama. La persona que integra registra la revisión y el visto bueno en el PR. La regla permite revisión por el propietario cuando es el único mantenedor, sin exigir un segundo revisor.
3. Integra con merge o squash. Espera a que `Pruebas Nexo Beta` termine con éxito para el SHA de resultado del PR en `nexo/beta`.
4. Desde una copia revisada del repositorio, ejecuta el comando con PowerShell 7 y Vercel CLI autenticado mediante `vercel login`. Usa el número de PR y el SHA completo del merge. El operador mantiene las publicaciones en serie.

   ```powershell
   pwsh -NoProfile -File scripts/publicar-nexo-beta.ps1 -PullRequest 123 -Sha SHA_COMPLETO
   ```

   Agrega `-SoloValidar` para comprobar GitHub sin modificar Vercel. El script confirma rama y PR integrados, reglas, comprobación verde del SHA, proyecto, alias y alcance de la clave. Después actualiza únicamente `NEXO_V1_COMMIT` en Preview de `nexo/beta`, solicita ese SHA a Vercel, comprueba el despliegue y prueba el estado de acceso del alias. La sesión local de Vercel CLI evita guardar tokens de publicación en GitHub Actions. El `git.deploymentEnabled` de `telegram/vercel.json` desactiva el despliegue automático al recibir commits de la rama beta.

5. Verifica el acceso con la cuenta habitual desde el alias. Las siguientes fases reutilizan la clave de la rama y el mismo origen de las cookies. Volver a iniciar sesión puede ser necesario al cambiar desde el alias de una fase anterior o si la sesión venció.

## Reversión y diagnóstico

- Para revertir código, abre un PR desde `nexo/beta` con `git revert` de los cambios. Ejecuta las mismas pruebas y publica el SHA nuevo. El despliegue anterior conserva su configuración durante la compilación. El proceso opera solo en Preview.
- Un error de compilación conserva el alias de la última versión lista. Puedes repetir la publicación del mismo SHA aprobado. Si GitHub ya contiene otro SHA, usa el PR de la cabecera actual.
- Si aparece «El acceso a cuentas requiere un entorno de prueba aislado», comprueba primero que la URL sea el alias estable. Revisa la clave Sensitive de la rama y que el SHA del alias coincida con el autorizado. Crea un despliegue nuevo al cambiar una variable.
- Para suspender el acceso por un incidente, revoca la clave dedicada de Nexo Beta en Supabase. Restablece una clave exclusiva de la misma rama si corresponde y vuelve a publicar. La revocación de la clave dedicada se limita a sus consumidores.
- Las migraciones futuras tienen su autorización y verificación de respaldo propias. El script publica código y actualiza su SHA, sin ejecutar SQL. Bitácora V1 y los 12 Cron mantienen su operación actual.
