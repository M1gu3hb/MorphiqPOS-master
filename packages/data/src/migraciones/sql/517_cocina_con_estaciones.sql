-- 517 · La pantalla de cada estación de cocina.
--
-- Lo que se cancela ya no desaparece solo: se queda tachado hasta que alguien de la cocina dice «Enterado». Aquí se anota
-- cuándo y quién. Vacío: nadie lo ha visto. El motor viejo no lee estas columnas. No se cambia ningún dato.

alter table public.comanda_items
  add column cancelacion_vista_en timestamptz,
  -- Vacío con fecha: lo vio un teléfono de la estación, que no es de nadie.
  add column cancelacion_vista_por uuid references public.empleos (id) on delete set null,
  add constraint comanda_item_vista_con_fecha check (
    cancelacion_vista_por is null or cancelacion_vista_en is not null
  );

comment on column public.comanda_items.cancelacion_vista_en is
  'Cuándo se enteró la cocina de que se canceló. Vacío: todavía no.';

-- Cada pantalla pregunta cada pocos segundos: que no recorra todo lo servido desde que abrió el negocio.
create index comandas_recien_servidas on public.comandas (organizacion_id, sucursal_id, entregada_en)
  where estado = 'entregado';
create index comandas_recien_canceladas on public.comandas (organizacion_id, sucursal_id, updated_at)
  where estado = 'cancelado';
-- Lo que suele tardar un platillo: sus últimas veces.
create index comanda_items_lo_que_tarda on public.comanda_items (organizacion_id, producto_id, listo_en)
  where listo_en is not null;
