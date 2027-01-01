-- 565 · Al unir dos fichas del mismo cliente, lo de una tarjeta de cliente frecuente pasa a la otra.
--
--   · fidelidad_movimientos.vino_de   de qué tarjeta era cuando pasó. Nulo: siempre ha sido de ésta
--
-- Sólo agrega: una columna nula y el permiso para decir de qué tarjeta es un movimiento. Lo que pasó —cuánto, cuándo,
-- con qué cuenta y quién lo hizo— sigue sin poderse cambiar ni borrar.

alter table public.fidelidad_movimientos
  add column vino_de uuid,
  add constraint movimiento_vino_de_misma_org foreign key (vino_de, organizacion_id)
    references public.fidelidad_tarjetas (id, organizacion_id) on delete restrict;

create index fidelidad_movimientos_por_origen on public.fidelidad_movimientos (vino_de) where vino_de is not null;

do $$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant update (tarjeta_id, vino_de) on table public.fidelidad_movimientos to morphiqpos_app;
  end if;
end;
$$;

comment on column public.fidelidad_movimientos.vino_de is 'De qué tarjeta era, si se juntó con ésta al unir dos fichas.';
