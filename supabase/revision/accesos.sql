-- Revisión de solo lectura. Ejecutar en una copia con los mismos roles y ACL.
select n.nspname as esquema, p.proname as funcion,
       pg_get_function_identity_arguments(p.oid) as argumentos,
       pg_get_userbyid(p.proowner) as propietario, p.proconfig as configuracion,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_ejecuta,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_ejecuta
from pg_proc p
join pg_namespace n on p.pronamespace = n.oid
where n.nspname in ('privado', 'public') and p.prosecdef
order by esquema, funcion, argumentos;

select schemaname, tablename, rowsecurity
from pg_tables where schemaname in ('privado', 'public')
order by schemaname, tablename;

select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname in ('privado', 'public')
order by schemaname, tablename, policyname;
