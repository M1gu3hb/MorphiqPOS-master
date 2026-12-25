-- 516 · La estación de un solo platillo.
--
-- A qué estación de cocina va cada platillo lo dice su parte de la carta. Aquí, el que va a otra: el postre que se
-- termina en la barra. Vacío: el de su parte. La 523, de la carta, pone la misma columna si todavía no está.
-- El motor viejo no la lee. No se cambia ningún dato.

alter table public.productos add column if not exists estacion_preparacion_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'productos_estacion_misma_org') then
    alter table public.productos add constraint productos_estacion_misma_org
      foreign key (estacion_preparacion_id, organizacion_id)
      references public.estaciones_preparacion (id, organizacion_id) on delete set null (estacion_preparacion_id);
  end if;
end;
$$;

comment on column public.productos.estacion_preparacion_id is
  'La estación que lo prepara, si no es la de su parte de la carta. Vacío: ésa.';
