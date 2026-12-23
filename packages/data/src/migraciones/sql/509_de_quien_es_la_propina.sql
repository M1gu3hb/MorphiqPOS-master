-- 509 · De quién es la propina de cada pago.
--
-- Es de quien atendía la mesa al cobrarse, no de quien cobró; y una parte puede ser de cocina. Las dos cosas se
-- anotan en el pago: si después la mesa cambia de mano o la dueña cambia el porcentaje, lo ya cobrado no se
-- mueve. Vacíos: es de antes, lo cobró el motor viejo, que no lee estas columnas, o era para llevar. Entonces
-- sale «sin asignar» y no se adivina.
-- Cada entrega dice para quién fue. Vacío: salió de la caja sin decirlo, como hasta ahora.
-- No se borra ni se cambia ningún dato.

alter table public.pagos
  add column empleado_atiende_id uuid,
  add column propina_cocina_pct smallint,
  -- De la misma organización, como quien lo cobró (508).
  add constraint pagos_atiende_misma_org foreign key (empleado_atiende_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete set null (empleado_atiende_id),
  add constraint pagos_propina_cocina_valida check (propina_cocina_pct between 0 and 100);

comment on column public.pagos.empleado_atiende_id is
  'De quién es su propina: quien atendía al cobrarse, o a quien se le dio después. Vacío: sin asignar.';
comment on column public.pagos.propina_cocina_pct is
  'Qué parte de su propina es de cocina, en porcentaje, como estaba al cobrarse. Vacío: nada.';

alter table public.propinas_entregadas
  add column para text,
  add constraint propinas_entregadas_para_valida check (para in ('persona', 'cocina'));

comment on column public.propinas_entregadas.para is
  'A quién se le dio: la persona del pago, o cocina. Vacío: se entregó sin decir a quién.';
