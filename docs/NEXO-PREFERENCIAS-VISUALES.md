# Preferencias visuales

## Dispositivo y cuenta

La clave local `nexo-experiencia` admite la versión 1 de Claude y se escribe con versión 2 al cambiar los ajustes. Conserva `v`, `experiencia`, `origen`, `nivel`, `fx` y `ambiente`, y añade `material` y `sincronizarEfectos`. Los interruptores de una configuración antigua irregular se conservan como Personalizado. Las direcciones usan los IDs de [Experiencias Nexo](NEXO-EXPERIENCIAS.md).

Una selección automática tiene `origen: "auto"`. Al iniciar sesión, una cuenta con tema histórico recibe su estilo previo mientras carezca de una selección explícita. Liquid es el valor inicial para cuentas nuevas. La experiencia remota se aplica en memoria. El almacenamiento local conserva únicamente los ajustes visuales del dispositivo.

La cuenta guarda la experiencia explícita, el material y `ambiente`. Ligero, Equilibrado, Completo, Personalizado e interruptores son locales por defecto. «Sincronizar efectos» adjunta `nivel` y `fx` a lo que comparte la cuenta. Un error de sincronización mantiene la elección local y se indica en Personalización.

## Contrato

`POST /api/web`, operación `experiencia`, recibe `datos.experiencia` y devuelve `{experiencia_visual}`. Un objeto de cuenta usa `v: 2`, `origen: "usuario"`, un ID permitido, `ambiente` permitido o nulo y `material: "auto" | "liquid" | "solido"`. Para mantener efectos locales se envía `nivel: null` y `fx: null`. Al compartir efectos se envían un nivel válido y cuatro booleanos de transparencia, desenfoque, animaciones e iluminación.

`perfil` incluye `experiencia_sincronizable` y, si existe, `experiencia_visual`. La sincronización exige la rama autorizada de Fase 7, su bandera propia y el permiso existente `tema`. El servidor y PostgreSQL validan la forma y resuelven al titular desde la sesión. El tema histórico mantiene su contrato y su persistencia.

La [migración aditiva](../supabase/fase7/migrations/20261212173231_nexo_fase7_experiencia.sql) crea una tabla privada con RLS. Solo el servidor ejecuta la RPC y solo el actor verificado con permiso `tema` puede escribir su fila. El corte de Supabase bot-apuestas ya está aplicado y el flag queda limitado al Preview de Fase 7. Retirar ese flag pausa la sincronización y conserva las filas y los ajustes por dispositivo.
