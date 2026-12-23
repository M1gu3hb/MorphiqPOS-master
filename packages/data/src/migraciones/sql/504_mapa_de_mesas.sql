-- 504 · Editar el mapa de mesas: pisos, secciones de una sucursal y el acomodo de cada mesa.
--
--   · pisos               las pestañas del mapa de una sucursal. Sin ninguno, el mapa es uno solo
--   · zonas.sucursal_id   de quién es la sección. Vacío en las de antes, que son de todo el negocio
--   · zonas.piso_id       en qué piso está. Vacío: en el primero
--   · mesas.acomodo       cómo se dibuja: centro, medidas, giro y sillas de cada lado, en los puntos del plano
--                         nuevo. Va junto porque sólo se dibuja, nadie calcula con él en la base
--
-- La posición y el tamaño de siempre se siguen escribiendo, traducidos, para el motor viejo. Si él mueve la
-- mesa, dejan de coincidir y el acomodo ya no vale. No se borra ni se cambia ningún dato.

create table public.pisos (
  id               uuid        primary key default gen_random_uuid(),
  organizacion_id  uuid        not null,
  sucursal_id      uuid        not null,
  nombre           text        not null check (length(btrim(nombre)) between 1 and 40),
  orden            integer     not null default 0,
  activo           boolean     not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint pisos_id_org_unica unique (id, organizacion_id),
  constraint pisos_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade
);

create index pisos_por_sucursal on public.pisos (organizacion_id, sucursal_id, orden) where activo;

create trigger pisos_tocar_updated_at
  before update on public.pisos for each row execute function public.tocar_updated_at();

alter table public.zonas
  add column sucursal_id uuid,
  add column piso_id uuid,
  add constraint zonas_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete restrict,
  add constraint zonas_piso_misma_org foreign key (piso_id, organizacion_id)
    references public.pisos (id, organizacion_id) on delete set null (piso_id);

alter table public.mesas
  add column acomodo jsonb check (jsonb_typeof(acomodo) = 'object');

comment on table public.pisos is 'Las pestañas del mapa de mesas de una sucursal.';
comment on column public.zonas.sucursal_id is
  'De qué sucursal es la sección. Vacío: la hizo el motor viejo y es de todo el negocio.';
comment on column public.zonas.piso_id is 'En qué piso está. Vacío: en el primero.';
comment on column public.mesas.acomodo is
  'Cómo se dibuja en el mapa nuevo: x, y, ancho, alto, giro, sillas y banco.';

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────

do $$
declare
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated');

  alter table public.pisos enable row level security;
  alter table public.pisos force row level security;
  if roles_publicos is not null then
    execute format('revoke all privileges on table public.pisos from %s', roles_publicos);
  end if;
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update, delete on table public.pisos to morphiqpos_app;
  end if;
end;
$$;
