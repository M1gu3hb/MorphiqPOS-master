-- 561 · Las secciones de la carta, las opciones que se quitan y dónde se ve un platillo.
--
--   · categorias.quitada               lo que hace falta para regresar una sección: su nombre, a cuál pasaron sus
--                                      platillos y cuáles eran. Nula si no se ha quitado
--   · modificadores.quitado_en         cuándo se quitó un grupo de opciones. Sus platillos lo siguen teniendo anotado,
--                                      así que al regresar vuelve a su lugar en cada uno
--   · productos.visible_para_llevar    si se ofrece en un pedido para llevar. Nulo, como nace: donde se vea en Orden
--
-- Nada se borra. Lo vendido y lo que ya se pidió no lee ninguna de las tres. Sólo agrega.

alter table public.categorias
  add column quitada jsonb check (jsonb_typeof(quitada) = 'object');
alter table public.modificadores
  add column quitado_en timestamptz;
alter table public.productos
  add column visible_para_llevar boolean;

comment on column public.categorias.quitada is
  'Si se quitó de la carta: {nombre, pasaronA, platillos, en}. Con eso se regresa.';
comment on column public.modificadores.quitado_en is
  'Cuándo se quitó de la biblioteca de opciones. Nulo en los que siguen y en los que apagó el motor viejo.';
comment on column public.productos.visible_para_llevar is
  'Si se ofrece en un pedido para llevar. Nulo: igual que en Orden.';
