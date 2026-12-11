-- Solo para el proyecto aislado. Sustituye el UUID por el de un usuario real de Auth
-- confirmado por su propietario. No incluye contraseña ni datos de V1.
do $$
declare
  auth_id_demo uuid := '00000000-0000-0000-0000-000000000000';
  cuenta text := 'w' || replace(auth_id_demo::text, '-', '');
begin
  if to_regclass('privado.nexo_cuentas') is null or not exists (
    select 1 from auth.users where id = auth_id_demo and email_confirmed_at is not null
  ) then
    raise exception 'Primero crea y verifica el usuario de demostración del proyecto beta.';
  end if;
  if exists(select 1 from privado.nexo_cuentas where auth_id = auth_id_demo) then
    raise exception 'La cuenta ya está vinculada. Se conservan sus datos y preferencias.';
  end if;
  insert into public.usuarios(chat_id, nombre, perfil)
  values (cuenta, 'Nexo Demo · datos ficticios',
    '{"bio":"Cuenta de demostración. Las publicaciones y el registro personal son ficticios."}'::jsonb);
  insert into privado.nexo_cuentas(auth_id, usuario) values (auth_id_demo, cuenta);

  insert into public.apuestas(usuario, seleccion, cuota, monto, resultado, cerrada, cartera, logo)
  values (cuenta, 'Ejemplo ficticio · registro personal de prueba', 2.15, 10, 'gana', now(), 'libre', ''),
    (cuenta, 'Ejemplo ficticio · resultado perdido', 1.85, 15, 'pierde', now(), 'libre', '');

  insert into public.publicaciones(usuario,texto,expira,historia)
  values (cuenta, 'Demostración ficticia de una publicación en Comunidad.', now() + interval '7 days', false),
    (cuenta, 'Historia ficticia para probar el visor de Nexo.', now() + interval '24 hours', true);

  insert into public.avisos_bandeja(usuario,tipo,titulo,cuerpo,url)
  values (cuenta, 'comunidad', 'Notificación de demostración', 'Este aviso ficticio comprueba la bandeja.', '/#comunidad');
end;
$$;
