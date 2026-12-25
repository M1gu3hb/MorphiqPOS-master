-- 515 · El descuento que se quitó solo, para poder deshacerlo.
--
-- Cuando una cuenta baja y su descuento ya no cabe, se le quita. Si quien lo hizo se arrepiente, «Deshacer» regresa el
-- platillo y también el descuento, tal como estaba: cuánto era, por qué, quién lo autorizó y con qué tope.
-- Vacío: no se le ha quitado ninguno, o ya se puso otro. El motor viejo no lee esta columna. No se cambia ningún dato.

alter table public.ordenes
  add column descuento_quitado jsonb check (jsonb_typeof(descuento_quitado) = 'object');

comment on column public.ordenes.descuento_quitado is
  'El descuento que se quitó solo porque la cuenta bajó, y cuándo. Vacío: ninguno.';
