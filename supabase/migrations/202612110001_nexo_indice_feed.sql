-- Ejecutar primero en una copia aislada. Revisar el plan y el tamaño de la tabla.
-- El RPC actual filtra por activa y no muro, y ordena por fecha de creación.
-- El id desempata cuando se añada un cursor de paginación.
create index concurrently if not exists nexo_publicaciones_feed_cursor
  on public.publicaciones (creada desc, id desc)
  where activa and not muro;
