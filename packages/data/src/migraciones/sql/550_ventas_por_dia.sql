-- La lista de Ventas pregunta cada cinco segundos por las de un día en una sucursal: sin esto recorre todas las que
-- ha habido.
create index ordenes_por_dia_de_cobro
  on public.ordenes (organizacion_id, sucursal_id, cerrada_en);
