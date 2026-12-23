-- 512 · El tope con que se dio cada descuento.
--
-- Un descuento en porcentaje crece con su cuenta, pero no pasa de lo que podía autorizar quien lo puso. Ese tope se
-- leía de los ajustes de hoy, así que bajarlo cambiaba cuentas ya abiertas. Aquí se guarda el del momento en que se dio.
-- Vacío: se dio antes de esto. A ésas se les anota el que valía cuando el negocio cambie sus topes.
-- El motor viejo no lee estas columnas. No se borra ni se cambia ningún dato.

alter table public.ordenes
  -- En puntos base: 1000 es 10 %.
  add column descuento_tope_bp integer check (descuento_tope_bp between 0 and 10000),
  -- Además, un tope en dinero. Vacío: no lo tiene.
  add column descuento_tope_centavos bigint check (descuento_tope_centavos >= 0),
  add constraint orden_tope_del_descuento check (
    (descuento_tope_bp is null or descuento_tipo is not null)
    and (descuento_tope_centavos is null or descuento_tope_bp is not null)
  );

comment on column public.ordenes.descuento_tope_bp is
  'Hasta qué porcentaje podía dar quien autorizó el descuento, ese día. Vacío: no se anotó.';
