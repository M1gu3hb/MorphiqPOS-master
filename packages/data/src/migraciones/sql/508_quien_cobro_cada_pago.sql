-- 508 · Quién cobró cada pago.
--
-- La cuenta ya guarda quién la cobró (`ordenes.empleado_cobra_id`), pero es uno solo: si se paga en partes,
-- queda el de la última. Aquí cada pago dice el suyo, y de ahí sale en el corte lo que cobró cada quien. No
-- dice de quién es la propina: ésa es de quien atendía la mesa.
-- Vacío: lo cobró el motor viejo, que no lee esta columna, o es de antes; entonces vale el de su cuenta.
-- No se borra ni se cambia ningún dato.

alter table public.pagos
  add column empleado_cobra_id uuid,
  -- De la misma organización, como en la cuenta (004).
  add constraint pagos_cobra_misma_org foreign key (empleado_cobra_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete set null (empleado_cobra_id);

comment on column public.pagos.empleado_cobra_id is
  'Quién lo cobró. Vacío: vale el de su cuenta.';
