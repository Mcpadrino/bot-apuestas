# Nexo Fase 5

La rama `nexo/fase5-social` parte de `8489b44`. La rama remota `nexo/migracion-bitacora-v1` apuntaba al mismo commit al iniciar. El archivo histórico sigue referenciado por `archivo/bitacora-v1`.

## Primer tramo operativo

| Función | Resultado |
| --- | --- |
| Perfil propio | Edición de nombre, frase y biografía. La lectura de perfiles ajenos sigue usando los datos históricos. |
| Personalización | Guarda los cambios por campo en Nexo. Conserva colores, fondos, tipografía, estilos, esquinas, orden y tarjetas ocultas. |
| Equipo favorito | Usa el identificador de ESPN, permite quitar el equipo y conserva la intensidad de color. |
| Control de escrituras | Cada cuenta requiere un permiso por operación. La migración instala el esquema con los permisos cerrados. |
| PWA | El caché del shell incluye el módulo de preferencias. Las respuestas privadas se mantienen fuera del caché. |

Las escrituras del primer tramo residen en tablas privadas de Nexo y las vistas del propietario combinan sus cambios con los datos históricos. Las listas ajenas, los datos económicos, el avatar, la portada y las publicaciones mantienen los contratos previos. El laboratorio y la navegación conservan sus destinos actuales.

## Evidencia y activación

Las pruebas usan dos cuentas ficticias y el esquema histórico en PostgreSQL local embebido. Verifican la separación de cuentas, el bloqueo por permisos, el acceso de solo lectura anterior, los cambios de perfil y tema, y la reversión. Las pruebas de navegador cubren la edición y sincronización en una pantalla de tamaño móvil. El [procedimiento de transición](TRANSICION-OPERATIVA.md) describe el respaldo, la aprobación y la activación del Preview.

Pasaron las 20 pruebas de `npm test` en `telegram/` y las 2 de `python -m unittest laboratorio.test_evaluar` en la raíz.

La activación en el proyecto compartido exige la aprobación del propietario y una clave exclusiva para la rama. La entrega distingue el código probado de cualquier cambio aplicado al proyecto compartido.

## Siguientes tramos

1. Extender las operaciones personales a avatar, portada y Bitácora. Los adjuntos requieren validación y almacenamiento privado. Los resultados personales requieren pruebas de propiedad, edición concurrente e integridad.
2. Extraer la identidad social y construir publicaciones, historias y relaciones con visibilidad comprobada en la base. Mantener el registro cerrado durante la transición.
3. Agregar cursor cronológico, feed de seguidos, comentarios, bloqueos, reportes, moderación y gestión de avisos. Los perfiles parten con las cantidades económicas privadas.
4. Transferir las automatizaciones por responsabilidad y probar el cambio de un único escritor. Mantener las integraciones Telegram existentes mientras se verifican sus sustitutos.

La recuperación real por correo depende de configurar la URL y la plantilla de Supabase Auth para el dominio aprobado. Las pruebas controladas de Auth verifican el contrato de recuperación.
