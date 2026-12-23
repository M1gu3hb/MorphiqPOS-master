-- 506 · El IVA con que se abrió cada cuenta.
--
-- El IVA es uno para todo el negocio y vive en su configuración. Si se cambia a medio servicio, una cuenta ya
-- abierta conserva el suyo: a nadie se le cobra distinto de lo que leyó al pedir. Vacío: es de antes, o la
-- abrió el motor viejo; vale el que tenga guardado el negocio o, si nunca lo guardó, el 16 % incluido que él
-- supone, hasta que el nuevo la vuelva a sumar, que lo deja escrito aquí. Cero: sin IVA.
-- El motor viejo no lee estas columnas. No se borra ni se cambia ningún dato.

alter table public.ordenes
  add column iva_bp integer,
  add column iva_incluido boolean,
  add constraint ordenes_iva_valido check (iva_bp between 0 and 10000),
  add constraint ordenes_iva_completo check ((iva_bp is null) = (iva_incluido is null));

comment on column public.ordenes.iva_bp is
  'El IVA de esta cuenta, en puntos base: 1600 es 16 %, 0 es sin IVA. Vacío: con el que la hizo el motor viejo.';
comment on column public.ordenes.iva_incluido is
  'Si sus precios ya traen el IVA. Va con iva_bp.';
