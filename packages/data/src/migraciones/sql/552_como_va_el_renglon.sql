-- 552 · Con qué medida se vendió un platillo, y si se empaca aunque la mesa coma aquí.
--
-- Sólo agrega. El nombre y el precio de la medida ya se guardaban en el renglón, y también lo que pesó: aquí se suma cuál
-- fue, para poder cambiarla antes de mandarla. Lo de antes queda sin medida y para comer aquí, como estaba.

alter table public.orden_lineas
  add column medida_id uuid references public.producto_medidas (id) on delete set null,
  add column para_llevar boolean not null default false;
create index orden_lineas_por_medida on public.orden_lineas (medida_id) where medida_id is not null;

alter table public.comanda_items add column para_llevar boolean not null default false;

comment on column public.orden_lineas.para_llevar is 'Este platillo se empaca. No cambia el precio ni de quién es la cuenta.';
