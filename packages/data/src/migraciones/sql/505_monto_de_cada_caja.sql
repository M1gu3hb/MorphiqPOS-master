-- 505 · Con cuánto abre cada caja.
--
-- El monto fijo es uno para todo el negocio y vive en su configuración. Aquí va el de una caja que abre con
-- otro. Vacío: como todas. El motor viejo no lee esta tabla. No se borra ni se cambia ningún dato.

alter table public.cajas
  add column fondo_fijo_centavos bigint check (fondo_fijo_centavos >= 0);

comment on column public.cajas.fondo_fijo_centavos is
  'Con cuánto abre esta caja, en centavos. Vacío: con lo de todas.';
