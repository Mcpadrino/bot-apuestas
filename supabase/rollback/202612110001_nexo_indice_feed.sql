-- Ejecutar fuera de una transacción, igual que la migración de ida.
drop index concurrently if exists public.nexo_publicaciones_feed_cursor;
