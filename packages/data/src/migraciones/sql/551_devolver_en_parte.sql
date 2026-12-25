-- 551 · Devolver una venta en parte, y corregir cómo se pagó.
--
-- Lo de siempre no cambia: `pago_id` sigue diciendo «este pago quedó devuelto entero», uno por pago. Lo que se regresa
-- de un pago sin acabárselo lleva `de_pago_id`, y de ésas puede haber varias.
--   · operacion_id      la operación que la hizo: así se deshace completa
--   · en_parte          la cuenta siguió cobrada: no cuenta como cancelada en el corte
--   · terminal_en/_por  cuándo y quién dijo que ya se regresó en la terminal o en el banco. Es lo único que se escribe
--                       después de hecha
--
-- Sólo agrega: columnas nulas o con valor de fábrica, y dos clases más de operación.

alter table public.devoluciones
  add column de_pago_id   uuid references public.pagos (id) on delete restrict,
  add column operacion_id uuid,
  add column en_parte     boolean not null default false,
  add column terminal_en  timestamptz,
  add column terminal_por uuid references public.empleos (id) on delete restrict,
  add constraint devolucion_entera_o_en_parte check (pago_id is null or de_pago_id is null),
  add constraint devolucion_por_la_terminal check (terminal_en is null or metodo in ('tarjeta', 'transferencia')),
  add constraint devoluciones_operacion_misma_org foreign key (operacion_id, organizacion_id)
    references public.operaciones (id, organizacion_id) on delete restrict;

create index devoluciones_en_parte_por_pago on public.devoluciones (de_pago_id) where de_pago_id is not null;
create index devoluciones_por_operacion on public.devoluciones (operacion_id) where operacion_id is not null;

-- De qué venta es una operación, para contar todo lo que le ha pasado.
alter table public.operaciones
  add column orden_id uuid,
  add constraint operaciones_orden_misma_org foreign key (orden_id, organizacion_id)
    references public.ordenes (id, organizacion_id) on delete restrict,
  drop constraint operaciones_tipo_check,
  add constraint operaciones_tipo_check check (tipo in ('compra', 'gasto', 'pago', 'conteo', 'merma', 'consumo',
    'entrada', 'union', 'costo', 'precios', 'devolucion', 'correccion'));

create index operaciones_por_orden on public.operaciones (orden_id) where orden_id is not null;

do $$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant update (terminal_en, terminal_por) on table public.devoluciones to morphiqpos_app;
  end if;
end;
$$;

comment on column public.devoluciones.de_pago_id is 'De cuál pago salió, si no se devolvió entero.';
