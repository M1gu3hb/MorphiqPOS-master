-- 557 · Lo devuelto sin caja abierta sale en un corte, y la tarjeta de cliente se pone al día con lo que se devolvió.
--
--   · devoluciones.corte_id                   el corte en que salió lo que se regresó por la terminal o el banco sin ninguna
--                                             caja abierta. Sale en uno solo: el primero que se cierra después
--   · fidelidad_movimientos: `parte`          se devolvió una parte de la cuenta que sumó, o se deshizo esa devolución
--   · fidelidad_movimientos.cobrado_centavos  de la cuenta que sumó, todo lo que tenía cobrado, cuente o no para la tarjeta
--
-- Sólo agrega: dos columnas nulas y una clase más de movimiento.

alter table public.devoluciones
  add column corte_id uuid,
  add constraint devolucion_en_un_solo_corte check (corte_id is null or (sesion_caja_id is null and metodo <> 'efectivo')),
  add constraint devoluciones_corte_misma_org foreign key (corte_id, organizacion_id)
    references public.sesiones_caja (id, organizacion_id) on delete restrict;

create index devoluciones_por_corte on public.devoluciones (corte_id) where corte_id is not null;
create index devoluciones_sin_corte on public.devoluciones (sucursal_id)
  where sesion_caja_id is null and corte_id is null and operacion_id is not null;

alter table public.fidelidad_movimientos
  add column cobrado_centavos bigint check (cobrado_centavos >= 0),
  drop constraint fidelidad_movimientos_que_check,
  add constraint fidelidad_movimientos_que_check check (que in ('visita', 'puntos', 'mano', 'gana', 'llena', 'canje', 'regresa',
                                                               'deshace', 'caduca', 'parte'));

create index fidelidad_movimientos_por_cuenta on public.fidelidad_movimientos (cuenta_id, orden desc)
  where que in ('visita', 'puntos');

do $$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant update (corte_id) on table public.devoluciones to morphiqpos_app;
  end if;
end;
$$;

comment on column public.devoluciones.corte_id is 'Sólo si no había caja abierta: en qué corte salió.';
