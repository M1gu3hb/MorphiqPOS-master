-- 507 · Para cuándo se le prometió su pedido a quien viene por él.
--
-- El número, el nombre y el teléfono de un pedido para llevar ya tienen su columna (081, 191 y 194); la hora
-- no. Es un instante con zona: se dice y se lee en la hora del negocio, no en la del aparato. Vacía: en
-- cuanto esté. El motor viejo no la lee. No se borra ni se cambia ningún dato.

alter table public.ordenes
  add column prometida_para timestamptz;

comment on column public.ordenes.prometida_para is
  'Para cuándo se prometió un pedido para llevar. Vacía: en cuanto esté.';
