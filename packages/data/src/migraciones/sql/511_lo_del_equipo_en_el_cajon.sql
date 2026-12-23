-- 511 · La propina del equipo que se queda en el cajón.
--
-- Al cerrar, lo contado se reparte: primero la propina en efectivo que no se ha entregado, luego el fondo de
-- mañana y lo demás al banco. Lo del equipo se queda en el cajón y se sigue debiendo; aquí se guarda cuánto es, para
-- decirlo aparte del fondo al cerrar y al abrir al día siguiente.
-- Vacío: el corte o la apertura son de antes, o del motor viejo, que no lee estas columnas; entonces todo es fondo.
-- `fondo_inicial_centavos` sigue siendo todo lo que había al abrir. No se borra ni se cambia ningún dato.
-- No se amarran a las columnas de antes: el motor viejo puede corregir ésas sin saber de éstas.

alter table public.sesiones_caja
  -- Al abrir: qué parte de `fondo_inicial_centavos` es del equipo.
  add column fondo_del_equipo_centavos bigint check (fondo_del_equipo_centavos >= 0),
  -- Al cerrar: lo que se quedó del equipo, y lo que faltó para el fondo que se quería dejar.
  add column del_equipo_centavos bigint check (del_equipo_centavos >= 0),
  add column falta_para_el_fondo_centavos bigint check (falta_para_el_fondo_centavos >= 0);

comment on column public.sesiones_caja.fondo_del_equipo_centavos is
  'De lo que había al abrir, lo que es propina del equipo.';
comment on column public.sesiones_caja.del_equipo_centavos is
  'De lo que se quedó al cerrar, lo que es propina del equipo. Se sigue debiendo.';
