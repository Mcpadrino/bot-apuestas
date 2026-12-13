# Migración propuesta de identidad y roles

El UUID de `auth.users` identifica a la persona. El alias social, el correo y la clave histórica de Bitácora son atributos. El catálogo de roles propuesto vive en PostgreSQL privado y el backend determina el actor desde una cookie de sesión revocable. Supabase Auth conserva sus sesiones internas de proveedor. Nexo termina con un solo emisor y un solo almacén de sesiones de aplicación.

| Rol | Alcance de destino |
| --- | --- |
| Miembro | Perfil propio, Comunidad, Bitácora propia y Web Push en los módulos habilitados. Acceso a publicaciones ajenas solo por visibilidad. |
| Moderador | Alcance de miembro y gestión de contenido reportado. |
| Administrador | Alcance de miembro y gestión de invitaciones y estado de cuentas. Las acciones se auditan. |
| Propietario | Gestión explícita de roles y operaciones aprobadas de titularidad histórica. Mantiene el vínculo ya verificado. |

La suspensión es un estado de cuenta, nunca un rol. Los roles de moderación y administración se asignan por separado. Una invitación solo emite el rol Miembro. El acceso al histórico siempre comprueba el vínculo de la misma identidad, además de la capacidad de lectura.

## Ensayo de paridad

- Construir en un entorno restaurado una proyección por UUID a partir de la cuenta Auth, `nexo_v1_cuentas`, `nexo_beta_invitados` y perfiles sociales. Si dos fuentes reclaman el mismo UUID como identidades distintas, detener la copia y resolverlo con evidencia. Los usuarios V1 que carecen de UUID Auth quedan en el archivo hasta un reclamo de identidad verificado.
- Cotejar las concesiones efectivas de contenido, Bitácora, interacciones, Push e invitadores con la futura matriz. Registrar sólo nombres de capacidades y diferencias. Preservar las excepciones verificadas del propietario. Antes del primer alta, probar exclusiones de moderación, rol administrativo y lectura V1 para un miembro ordinario.
- Comparar decisiones del adaptador antiguo y del nuevo en una base aislada para lectura propia y cruzada, altas, suspensiones, acceso a fotos, reportes y trabajos. Comparar también preferencias, avatar, portada, visibilidad, archivos y revocación de sesión. Las discrepancias bloquean el corte.
- Cambiar primero lectura de autorización, después emisión de sesión. En el corte de sesión, forzar reautenticación dentro de la ventana aprobada y revocar la capacidad de emitir cookies por la ruta anterior. Evitar mantener dos expositores de escritura o copiar hashes de sesión.
- Retirar las tablas y ramas transitorias del código activo después de un ciclo completo sin consultas ni escrituras antiguas y con reversión ensayada. La reversión selecciona un solo emisor previo y mantiene íntegros los datos y sus vínculos.

## Dependencias heredadas que condicionan el corte

Primero separar la credencial del escritor de resultados de Telegram conservando horarios, entradas y resultados. Después sustituir entrega y autenticación de pronósticos, respaldos y avisos, uno por vez. Melate debe conservar su cálculo y cambiar de consumidor del dominio antiguo. Preparar para cada firma privilegiada una matriz de consumidor legítimo, rol y credencial. Tras el ensayo de lectura y escritura fuera de V1, la revocación a `anon` y la rotación siguen su autorización individual. Los datos históricos y el código archivado conservan su trazabilidad.
