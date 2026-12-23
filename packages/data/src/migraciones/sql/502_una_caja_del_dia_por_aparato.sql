-- 502 · Una caja del día por aparato, aunque la de ayer siga esperando su corte.
--
-- La caja que se quedó abierta de otro día ya no cobra. Mientras se le hace su corte, el mismo aparato
-- abre otra y cobra en ella. Hasta aquí la base sólo dejaba una abierta por aparato, fuera del día que fuera.
--
--   · dia_de_trabajo  el día al que pertenece la caja. Lo calcula el motor con la hora de cambio de día del
--                     negocio: las 00:30 son todavía de ayer
--   · viene_de_id     el aparato de donde se trajo, para poder devolverla
--
-- El índice se cambia por otro con el MISMO nombre, porque los dos motores traducen ese error por su
-- nombre. El viejo no llena el día: para él dos vacíos cuentan como el mismo, y la regla sigue siendo
-- una abierta por aparato. No se borra ni se cambia ningún dato.

alter table public.sesiones_caja
  add column dia_de_trabajo date,
  add column viene_de_id uuid,
  add constraint sesiones_caja_viene_de_misma_org foreign key (viene_de_id, organizacion_id)
    references public.terminales (id, organizacion_id) on delete restrict;

drop index public.sesiones_caja_una_abierta_por_terminal;
create unique index sesiones_caja_una_abierta_por_terminal
  on public.sesiones_caja (terminal_id, coalesce(dia_de_trabajo, '-infinity'::date))
  where estado = 'abierta';

comment on column public.sesiones_caja.dia_de_trabajo is
  'El día de trabajo en que se abrió. Vacío en las del motor viejo.';
comment on column public.sesiones_caja.viene_de_id is
  'El aparato de donde se trajo la última vez. Vacío si no se ha traído o ya se devolvió.';
comment on index public.sesiones_caja_una_abierta_por_terminal is
  'Una caja abierta por aparato y día de trabajo. La de otro día puede seguir ahí, esperando su corte.';
