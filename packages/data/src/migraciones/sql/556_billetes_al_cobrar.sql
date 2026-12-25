-- 556 · Con qué billetes se pagó y qué se dio de cambio, si alguien lo quiso anotar.
--
--   · pagos.billetes               lo que dieron y el cambio de ese pago en efectivo
--   · movimientos_caja.billetes    lo que entró o salió sin ser venta
--   · devoluciones.billetes        lo que se le regresó. Si salió de varios pagos, va en uno: es una sola vez
--   · sesiones_caja.billetes       el fondo con que se abrió
--
-- Las cuatro guardan lo mismo: {"entran": [{"denominacionCentavos": 50000, "piezas": 1}], "salen": [...]}. Nulas: nadie lo anotó.
-- El dinero que debe haber no se calcula de aquí: esto sólo dice en qué piezas.
--
-- Sólo agrega cuatro columnas vacías. La app ya puede escribir en esas tablas.

alter table public.pagos
  add column billetes jsonb,
  add constraint pagos_billetes check (billetes is null or (
    coalesce(jsonb_typeof(billetes -> 'entran'), '') = 'array' and coalesce(jsonb_typeof(billetes -> 'salen'), '') = 'array'));

alter table public.movimientos_caja
  add column billetes jsonb,
  add constraint movimientos_caja_billetes check (billetes is null or (
    coalesce(jsonb_typeof(billetes -> 'entran'), '') = 'array' and coalesce(jsonb_typeof(billetes -> 'salen'), '') = 'array'));

alter table public.devoluciones
  add column billetes jsonb,
  add constraint devoluciones_billetes check (billetes is null or (
    coalesce(jsonb_typeof(billetes -> 'entran'), '') = 'array' and coalesce(jsonb_typeof(billetes -> 'salen'), '') = 'array'));

alter table public.sesiones_caja
  add column billetes jsonb,
  add constraint sesiones_caja_billetes check (billetes is null or (
    coalesce(jsonb_typeof(billetes -> 'entran'), '') = 'array' and coalesce(jsonb_typeof(billetes -> 'salen'), '') = 'array'));

comment on column public.pagos.billetes is 'Lo que dieron y el cambio, por denominación. Vale mientras el pago siga en efectivo y por lo mismo.';
