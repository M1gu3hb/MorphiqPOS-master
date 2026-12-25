-- 558 · Cerrar una sección completa.
--
--   · secciones_cerradas   cuál, en qué sucursal, quién la cerró y desde cuándo; y quién la abrió
--
-- Es de cada sucursal: las secciones que hizo el motor viejo pueden tener mesas en varias. Sólo agrega.

create table public.secciones_cerradas (
  id                uuid        primary key default gen_random_uuid(),
  organizacion_id   uuid        not null,
  sucursal_id       uuid        not null,
  zona_id           uuid        not null,
  empleado_id       uuid        not null,
  desde             timestamptz not null default now(),
  hasta             timestamptz,
  empleado_abre_id  uuid,
  constraint cerrada_abre_con_quien check ((hasta is null) = (empleado_abre_id is null)),
  constraint cerrada_zona_misma_org foreign key (zona_id, organizacion_id)
    references public.zonas (id, organizacion_id) on delete cascade,
  constraint cerrada_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint cerrada_empleado_misma_org foreign key (empleado_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict,
  constraint cerrada_abre_misma_org foreign key (empleado_abre_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict
);

create unique index cerrada_una_por_seccion
  on public.secciones_cerradas (zona_id, sucursal_id) where hasta is null;

comment on table public.secciones_cerradas is
  'Las secciones que no reciben gente nueva. Sin «hasta», sigue cerrada.';

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────

do $$
declare
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated');

  alter table public.secciones_cerradas enable row level security;
  alter table public.secciones_cerradas force row level security;
  if roles_publicos is not null then
    execute format('revoke all privileges on table public.secciones_cerradas from %s', roles_publicos);
  end if;
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update, delete on table public.secciones_cerradas to morphiqpos_app;
  end if;
end;
$$;
