-- 559 · El mapa de siempre: el que el negocio marcó para poder volver a él.
--
--   · mapas_de_siempre   uno por sucursal: sus pisos, sus secciones, sus mesas y quién atiende cada una
--
-- Va junto en un documento porque se guarda y se pone entero. No trae nada de lo que pasa en el servicio. Sólo agrega.

create table public.mapas_de_siempre (
  sucursal_id      uuid        primary key,
  organizacion_id  uuid        not null,
  mapa             jsonb       not null check (jsonb_typeof(mapa) = 'object'),
  empleado_id      uuid        not null,
  guardado_en      timestamptz not null default now(),
  constraint siempre_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint siempre_empleado_misma_org foreign key (empleado_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict
);

comment on table public.mapas_de_siempre is
  'El mapa que cada sucursal marcó como el de siempre, para volver a él.';

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────

do $$
declare
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated');

  alter table public.mapas_de_siempre enable row level security;
  alter table public.mapas_de_siempre force row level security;
  if roles_publicos is not null then
    execute format('revoke all privileges on table public.mapas_de_siempre from %s', roles_publicos);
  end if;
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update, delete on table public.mapas_de_siempre to morphiqpos_app;
  end if;
end;
$$;
