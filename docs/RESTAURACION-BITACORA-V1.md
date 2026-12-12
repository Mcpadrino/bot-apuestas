# Respaldo y restauración de Bitácora V1

El respaldo lógico de **bot-apuestas** se generó fuera del repositorio y se restauró en un PostgreSQL 17.11 local y aislado. La comprobación reprodujo las huellas y conteos de 77 tablas, las funciones, los permisos y la configuración de PostgreSQL. El directorio privado conserva el manifiesto y `restauracion-verificada.json`. [Copias de seguridad de Supabase](https://supabase.com/docs/guides/platform/backups)

## Crear el respaldo

1. Usar PostgreSQL 17 o superior con `pg_dump`, `pg_dumpall` y `pg_restore`. En Windows se pueden usar los binarios portátiles sin instalar un servicio. Indicar su directorio con `--pg-bin` si no están en PATH. [Binarios de PostgreSQL para Windows](https://www.enterprisedb.com/download-postgresql-binaries)
2. En el Dashboard del proyecto **bot-apuestas**, abrir **Connect → Session pooler** y copiar la cadena de la base `postgres`. En **Database → Settings → SSL Configuration**, descargar el certificado `prod-ca-2021.crt`. Pasarlo con `--certificado`. La herramienta exige que TLS valide el certificado y el nombre del servidor. Direct Connection también sirve si la red admite su host. [Configuración TLS de Supabase](https://supabase.com/docs/guides/platform/ssl-enforcement)
3. Ejecutar desde la raíz. Elegir un directorio privado nuevo, fuera del repositorio y de carpetas sincronizadas. La herramienta pide la conexión sin eco. Si una URI autorizada ya está en un archivo local privado de una línea, pasar solo su ruta mediante `--conexion-local`.

   ```powershell
   uv run --with 'psycopg[binary]' supabase/migracion-v1/operacion.py respaldo --directorio "$env:USERPROFILE/NexoRespaldo/bitacora-pre-nexo" --pg-bin "$env:USERPROFILE/nexo-pg17-tools/bin" --certificado "$env:USERPROFILE/Downloads/prod-ca-2021.crt"
   ```

   El directorio contiene el volcado lógico completo, roles sin contraseñas de rol, inventario con hashes, ACL y funciones, exportación de cron, versiones de extensiones y configuración de la base y sus roles. La misma instantánea de PostgreSQL se utiliza para volcar y calcular el inventario. Los archivos pueden incluir datos privados, filas de sesión, hashes de credenciales, imágenes embebidas y valores privados de configuración. Guardarlos cifrados y con acceso limitado. La salida de diagnóstico del cliente permanece en ese directorio. Nunca subas el directorio a GitHub ni pegues su contenido en chat.

4. Guardar también fuera del repositorio las configuraciones de Authentication, Storage, Webhooks e integraciones de Supabase, y los nombres y alcance de variables Vercel/GitHub. Conservar las claves externas en el gestor autorizado o documentar su rotación. Los ajustes de plataforma y los objetos de Storage no están completamente incluidos en un dump lógico. El script detiene la preparación si detecta nuevos objetos en Storage para que sus bytes se exporten y verifiquen aparte. En el inventario actual las imágenes estaban en PostgreSQL. [Alcance de restauración de Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

## Verificar que se restaura

1. Preparar un PostgreSQL local descartable con la misma versión mayor y las extensiones de la fuente. Es necesario un entorno compatible con Supabase, incluidas `pg_cron`, `pg_net` y Vault. Preparar los roles requeridos a partir de `roles.sql` mediante revisión de los roles que ya tenga el servidor. El instalador **no** sobreescribe una base local con tablas de aplicación ni modifica roles. Arrancar con salida de red bloqueada para impedir peticiones a Vercel, Telegram, GitHub y fuentes deportivas. Deshabilitar los trabajos de cron con `cron.launch_active_jobs=off` en la configuración del servidor local y verificarlo antes de restaurar. [Configuración de pg_cron](https://github.com/citusdata/pg_cron#extension-settings)

   En el ensayo se usó la misma imagen de PostgreSQL de Supabase. El clúster local se inicializó con `supabase_admin` e ICU según `configuracion.json`, para reproducir las membresías con su otorgante original. Al cargar una copia de trabajo de `roles.sql`, se omitió solo el `CREATE ROLE` del rol que `initdb` ya había creado. Después se reprodujeron el dueño, los permisos y los ajustes de la base según el inventario. Aplicar ese procedimiento únicamente al entorno local descartable. El respaldo original conserva todos sus archivos y sus hashes.
2. Ejecutar `verificar` con el mismo directorio y binarios. Introducir únicamente la conexión de la base de pruebas en `localhost`. Restaura con `pg_restore` en una transacción y, si la extensión no incluyó sus tablas de cron, usa el archivo complementario para reproducir el contenido en tablas vacías. Compara los conteos y huellas de las tablas archivadas, funciones, ACL y RLS. Solo si coinciden aparece `restauracion-verificada.json`. Inspeccionar además que las preferencias y publicaciones con adjuntos sean legibles. Si hay diferencias, atenderlas en la copia local y conservar el proyecto original en pausa de migración.

   ```powershell
   uv run --with 'psycopg[binary]' supabase/migracion-v1/operacion.py verificar --directorio "$env:USERPROFILE/NexoRespaldo/bitacora-pre-nexo" --pg-bin "$env:USERPROFILE/nexo-pg17-tools/bin"
   ```

3. Tras comprobar el contenido, guardar en privado dos copias cifradas del directorio. El archivo de verificación debe corresponder al manifiesto y sus hashes. No se usa un respaldo verificado de otro proyecto.

## Preparar, habilitar y revertir

Con el respaldo restaurado, `preparar` aplica la migración a la referencia validada dentro de una sola transacción. El acceso queda apagado. Después de comprobar la identidad, `vincular --auth-id <uuid-verificado>` pide el nombre web histórico sin mostrarlo. `habilitar` exige que esa vinculación exista y que coincida el manifiesto verificado. Los tres reciben el mismo `--directorio` y usan la conexión de Bitácora, nunca la de la cafetería. La ruta de producción de Bitácora no se reasigna. [Configuración del Preview exacto](MIGRACION-BITACORA-V1.md)

Para revertir la consulta, ejecutar `supabase/migracion-v1/desactivar.sql` en el proyecto verificado. Deshabilita la compuerta y expira solo las sesiones nuevas. Quitar las variables restringidas de la rama y redeplegar Preview. No se borran ni se reinstalan tablas y los jobs históricos siguen en su lugar.

Una restauración sobre un proyecto vivo implica una operación distinta. Primero se ensaya sobre un destino aislado, se cuantifica cuánto dato nuevo quedaría fuera del respaldo, se toma un volcado adicional y se solicita autorización expresa. No ejecutar `pg_restore --clean`, reset ni una importación masiva sobre producción durante esta primera etapa.
