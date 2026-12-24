-- 519 · El rol de la app puede con las sesiones.
--
-- La 051 hizo la tabla y no le dio permiso a nadie: en la base de verdad se dio a mano, y en una hecha sólo con estas
-- migraciones no se puede ni entrar. Aquí queda escrito. Donde ya lo tiene, no cambia nada; no se toca ningún dato.

do $$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update, delete on table public.sesiones to morphiqpos_app;
  end if;
end;
$$;
