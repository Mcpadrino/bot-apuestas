# Roadmap de Nexo

| Iteración | Entregable y comprobación |
| --- | --- |
| Primera base de Fase 2 | Cinco destinos, Inicio deportivo personalizable, Laboratorio recuperado, identidad PWA Nexo, transporte de fotos autenticado, ruta inicial para automatizaciones, auditoría y pruebas locales. |
| Identidad y operaciones | Preparar Supabase aislado. Verificar permisos reales, recuperación web, rate limiting, rotación y despliegue de sesiones nuevas junto a V1. Probar entrega Push en un dispositivo. Migrar resúmenes primero y después alertas, resultados, Progol y pronósticos con credenciales de trabajo separadas. |
| Comunidad | Diseñar publicaciones permanentes, filtros de visibilidad, páginas cronológicas con cursor `(creada,id)`, comentarios/respuestas y moderación. Añadir seguidores, guardados, búsqueda, etiquetas, comunidades y bloqueos. Aplicar las mismas reglas a textos, imágenes y notificaciones. |
| Deportes y Bitácora | Carga diferida de historial, agregados e índices validados con consultas reales. Completar calendario y fichas pre/postpartido. Comparar recuentos e importes del registro, exportación y hábitos con V1 bajo cuentas equivalentes. |
| Laboratorio | Capturar pronósticos inmutables con fecha de emisión, mercado, versión y fecha de corte de datos. Exportar conjuntos comparables para relevos temporales, validar modelos y conservar fallos y cambios de versión. |
| Marca y lanzamiento | Diseñar pantallas y estados según el handoff. Confirmar permisos de datos de terceros, rendimiento móvil, moderación y privacidad antes de publicar para una audiencia abierta. |

## Protocolo del Laboratorio

`laboratorio/evaluar.py` lee JSONL con los campos `evento`, `modelo`, `inicio`, `emitido`, `entrenado_hasta`, `resultado` y `probabilidades`. El resultado es una clase dentro del mercado. Usar un archivo por mercado o un identificador que incluya el mercado. Las fechas incluyen zona horaria. El corte separa entrenamiento de evaluación y cada estimación debe preceder el inicio del evento. Existen comprobaciones de distribución, duplicados y coherencia entre modelos.

Genera Brier multiclase (suma por clases promediada por evento), Log Loss con piso numérico de 1e-15, tamaño de muestra común y puntos de calibración por clase y decil. Pasar `--referencia` con una base uniforme, tasas históricas congeladas o mercado tomado antes del partido. Si hay varias versiones, usar identificadores distintos. Publicar cobertura y tamaño por clase junto con curvas. La intersección conserva la misma muestra para los modelos, pero puede sesgarla si faltan encuentros de forma sistemática. Repetir con distintos cortes cronológicos. Congelar los pronósticos antes de incorporar resultados. Las comprobaciones de fechas no pueden certificar cómo se construyó el dataset histórico.

```sh
python laboratorio/evaluar.py pruebas.jsonl --corte 2026-02-01T00:00:00Z --referencia uniforme
python -m unittest laboratorio.test_evaluar
```

Las pruebas usan casos controlados. Los archivos históricos actuales todavía requieren exportación y validación de fechas antes de publicar métricas reales.
