# Plan de retirada de Bitácora V1

El alias de producción de Bitácora V1 servía `main@c848d07` en estado READY. Se archivó ese SHA bajo [archivo/bitacora-v1-consolidacion](https://github.com/Mcpadrino/bot-apuestas/tree/archivo/bitacora-v1-consolidacion). Su etiqueta histórica previa se conserva.

## Evidencia de respaldo

- La copia completa de V1 restaurada en PostgreSQL local comprobó 77 tablas, funciones y permisos. Se volvió a comprobar la correspondencia de las seis huellas del manifiesto con el registro de restauración.
- También se volvieron a verificar las seis huellas del dump posterior del 13 de diciembre. Se restauraron en PGlite y cotejaron todas las columnas de apuestas (108 filas), movimientos (13), Progol (16) y Melate (330). El ensayo reproduce los valores del dump en tablas aisladas. El corte todavía requiere un respaldo que incluya las escrituras posteriores y una restauración completa del esquema, datos, permisos, objetos y configuración con consumidores deshabilitados. [Procedimiento existente](../RESTAURACION-BITACORA-V1.md)
- Guardar copias y evidencias fuera de Git. Definir una ventana de restauración y cuantificar las escrituras desde el snapshot. Cotejar por titular, ID de evento, concurso, huellas de adjuntos y permisos. Usar la copia para ensayo y no como reemplazo directo de una base viva.

## Orden del corte

1. Corregir Auth y verificar incorporación y recuperación reales. Validar tres invitados ordinarios con aislamiento y probar al propietario con sus registros anteriores.
2. Cambiar la identidad y la autorización por etapas. Aplicar primero el esquema aditivo y ejecutar comparaciones de alcance antes de retirar cada ruta.
3. Sustituir escritor de resultados y las demás dependencias en ventanas separadas. Pausar el anterior y esperar a que termine antes de habilitar el nuevo. Cotejar un ciclo real y ensayar la reversión. Migrar Melate desde el dominio antiguo sin reconstruirlo.
4. Cambiar consumidores de RPC y tablas a roles dedicados. Inventariar cada llamada legítima, ensayar revocaciones en la copia y comprobar un ciclo del bot, Nexo y Cron. Para cada secreto, registrar dependencias, rotación y revocación de la versión anterior. No reproducir valores. El recuento de concesiones no demuestra por sí mismo que una revocación sea compatible.
5. Probar Nexo en un entorno controlado sin acceso a servicios V1, incluidos lectura histórica, resultados, pronósticos, fotos, notificaciones, modelos, exportaciones y restauración. Documentar las últimas llamadas vivas por dominio y archivar lo que no sea necesario en Nexo.
6. Presentar el resultado y solicitar el corte definitivo del bot y el despliegue antiguo. Mantener un procedimiento para recuperar el último SHA de despliegue, la programación anterior y los perfiles y registros históricos.

La reversión vuelve a seleccionar el escritor anterior después de pausar el nuevo y conserva lo ya escrito. Una restauración de datos real exige un plan distinto y aprobación específica.
