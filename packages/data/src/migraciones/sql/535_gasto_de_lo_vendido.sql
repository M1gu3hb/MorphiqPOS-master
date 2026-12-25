-- 535 · Lo que gastó del almacén cada platillo que se mandó a cocina.
--
-- La receta puede cambiar entre que se manda y se cancela: se regresa lo que de verdad salió, no lo que hoy diga.

alter table public.orden_lineas
  -- De una pieza: [{"insumoId": …, "cantidad": "120.5"}]. Vacía: no gasta nada. Nula: no se ha mandado, o lo mandó el motor viejo.
  add column gasto           jsonb,
  -- Se canceló sin cocinar y ya volvió al almacén.
  add column gasto_regresado boolean not null default false,
  add constraint orden_lineas_gasto_es_lista check (gasto is null or jsonb_typeof(gasto) = 'array');
