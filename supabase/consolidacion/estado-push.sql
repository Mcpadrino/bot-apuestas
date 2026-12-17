-- Diagnóstico agregado de solo lectura. Misma ventana que el despachador.
-- El resultado de cada prueba individual sigue disponible en el panel del dispositivo.
with pendientes as (
  select q.tipo,case
    when q.creado<d.activado then 'suscripcion_cambio'
    when d.endpoint is null then 'sin_suscripcion'
    when q.creado<=now()-interval '24 hours'
      or (q.tipo='prueba' and q.creado<=now()-interval '10 minutes') then 'vencida'
    when q.despacho is not null then 'despacho_sin_confirmar'
    when q.intentos>=3 then 'intentos_agotados'
    when q.siguiente>now() then 'espera'
    else 'revisar_preferencias_y_visibilidad'
  end as estado
  from privado.nexo_fase8_push_cola q
  left join privado.nexo_fase8_push_dispositivos d on (d.titular,d.id)=(q.titular,q.dispositivo)
  where not q.terminado
)
select tipo,estado,count(*)::int as cantidad from pendientes group by tipo,estado order by tipo,estado;
