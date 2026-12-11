# Fase 4 de Nexo

La rama `nexo/fase4-integracion` parte de `3ee9ef9`. Se revisaron el handoff de Claude, el sistema de diseño, los documentos de arquitectura, seguridad, componentes y roadmap, y el diff contra `0d322a0`. Los cambios previos afectan shell, vistas, marca, fuentes, estilos, manifiesto, una tarjeta gráfica y fixtures. Las cuatro pruebas de integración de la base pasaron antes de editar.

- **Diseño.** Se conservan la marca, el riel, las tipografías, los presets, el orden de los módulos y los contratos DOM. Se añadieron controles de correo y contraseña que usan los mismos estilos de acceso, y un aviso de actualización. Las barras y diálogos conservan sus IDs y rutas.
- **Acceso.** La beta usa Supabase Auth por invitación con correo confirmado. Vercel resuelve la cuenta y emite una sesión mediante cookie HttpOnly. El contrato de acciones de Bitácora y Comunidad conserva el usuario interno y las RPC compatibles. El Preview sin configuración muestra marcadores públicos y explica el estado del acceso.
- **Datos.** Se preparó un bootstrap a partir del esquema histórico, con RLS, ACL de servidor, conservación de historias caducadas, un bucket privado y un seed de demostración que requiere una identidad real. Los archivos de modelos y el historial experimental quedan en sus rutas.
- **PWA.** Se añadió actualización a petición y caché del shell por versión. Se corrigió el nombre de variable que impedía servir el HTML desde caché. La prueba navega sin conexión y conserva cachés ajenas.
- **Automatización.** Se añadió transporte explícito de Preview para cargar Progol y proteger la actualización de Melate. Web Push puede operar con sus propias claves en ese entorno. Los jobs históricos apuntan a su despliegue actual.

La organización Supabase conectada, Ambarcake, usa el plan Free y tiene dos proyectos activos. Todavía no hay un proyecto Supabase de Nexo. No se autorizó cambiar de plan ni pausar otro proyecto. El bootstrap y el seed se ejecutaron únicamente en PostgreSQL aislado local. El [procedimiento de activación](CONFIGURACION-PREVIEW.md) indica el trabajo exacto que falta para una beta con cuentas en el teléfono. [Límite del plan Free](https://supabase.com/docs/guides/platform/billing-on-supabase)

El bloque social nuevo se mantiene fuera de esta entrega mientras se desbloquea el acceso real. [Roadmap de beta](ROADMAP-BETA.md)
