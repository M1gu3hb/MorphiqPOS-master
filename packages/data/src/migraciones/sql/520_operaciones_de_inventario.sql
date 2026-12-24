-- 520 · Lo que mueve existencia o dinero es una operación, y se deshace de una vez.
--
--   · operaciones          una compra, un conteo, una merma: quién, cuándo y qué. Deshacerla es otra operación
--                          que apunta a ella; nada se borra ni se corrige encima
--   · conteos_de_insumo    lo que se contó de cada insumo y lo que decía haber en ese momento
--   · insumo_presentaciones  cómo viene cuando se compra: «Caja», trae 12000
--   · columnas nuevas      de qué operación y de qué platillo es un movimiento, cuándo pasó de verdad, y del
--                          insumo: su versión, si se le lleva cuenta, si es gratis y con cuál se unió
--
-- Sólo agrega: tablas nuevas y columnas nulas o con valor de fábrica. El motor viejo no las conoce y sigue
-- escribiendo igual.

create table public.operaciones (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null,
  sucursal_id     uuid        not null,
  tipo            text        not null check (tipo in ('compra', 'gasto', 'pago', 'conteo', 'merma', 'consumo',
                                                       'entrada', 'union', 'costo', 'precios')),
  empleado_id     uuid        not null,
  -- Quién puso su PIN, si hizo falta.
  autoriza_id     uuid,
  -- Cuándo pasó. Sin señal llega después: `created_at` es cuándo llegó.
  hecha_en        timestamptz not null,
  created_at      timestamptz not null default now(),
  -- La clave de `motivos_merma`, si lleva.
  motivo          text        references public.motivos_merma (clave) on update cascade,
  nota            text        check (length(btrim(nota)) between 1 and 300),
  -- Lo que se necesita para deshacer lo que no es un movimiento: el costo o el precio de antes.
  detalle         jsonb       not null default '{}' check (jsonb_typeof(detalle) = 'object'),
  deshace_id      uuid,
  unique (id, organizacion_id),
  constraint operacion_no_se_deshace_sola check (deshace_id is distinct from id),
  constraint operaciones_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint operaciones_empleado_misma_org foreign key (empleado_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict,
  constraint operaciones_autoriza_misma_org foreign key (autoriza_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict,
  constraint operaciones_deshace_misma_org foreign key (deshace_id, organizacion_id)
    references public.operaciones (id, organizacion_id) on delete restrict
);

create unique index operaciones_se_deshace_una_vez on public.operaciones (deshace_id) where deshace_id is not null;
create index operaciones_por_sucursal on public.operaciones (sucursal_id, tipo, hecha_en desc);

-- ── El movimiento sabe de dónde viene ───────────────────────────────────────

alter table public.movimientos_stock
  add column operacion_id uuid,
  add column ocurrio_en   timestamptz,
  -- El platillo mandado a cocina que lo gastó. Cancelarlo regresa justo esto.
  add column renglon_id   uuid references public.orden_lineas (id) on delete set null,
  add constraint movimientos_stock_operacion_misma_org foreign key (operacion_id, organizacion_id)
    references public.operaciones (id, organizacion_id) on delete restrict;

create index movimientos_stock_por_operacion on public.movimientos_stock (operacion_id) where operacion_id is not null;
create index movimientos_stock_por_renglon on public.movimientos_stock (renglon_id) where renglon_id is not null;

comment on column public.movimientos_stock.ocurrio_en is 'Cuándo pasó, si no fue al escribirlo. Vacío: `created_at`.';

-- ── El insumo ───────────────────────────────────────────────────────────────

alter table public.insumos
  add column version      integer not null default 1,
  -- Falso: la sal, el agua. Se gasta sin que nadie lo cuente.
  add column lleva_cuenta boolean not null default true,
  -- Cuesta cero de verdad. Sin esto, cero es que todavía no se sabe. Si el motor viejo le pone costo, vale el costo.
  add column gratis       boolean not null default false,
  -- Resultó ser el mismo que otro: su historia se lee junto con la de ése.
  add column unido_a      uuid,
  add constraint insumo_no_se_une_solo check (unido_a is distinct from id),
  add constraint insumos_unido_misma_org foreign key (unido_a, organizacion_id)
    references public.insumos (id, organizacion_id) on delete restrict;

create index insumos_unidos on public.insumos (unido_a) where unido_a is not null;

create table public.insumo_presentaciones (
  id              uuid          primary key default gen_random_uuid(),
  organizacion_id uuid          not null,
  insumo_id       uuid          not null,
  nombre          text          not null check (length(btrim(nombre)) between 1 and 40),
  -- Cuánto trae, en la unidad del insumo.
  trae            numeric(14,4) not null check (trae > 0),
  activa          boolean       not null default true,
  usada_en        timestamptz,
  created_at      timestamptz   not null default now(),
  constraint presentaciones_insumo_misma_org foreign key (insumo_id, organizacion_id)
    references public.insumos (id, organizacion_id) on delete cascade
);

create unique index insumo_presentaciones_nombre on public.insumo_presentaciones (insumo_id, public.clave_texto(nombre)) where activa;

-- ── Lo contado ──────────────────────────────────────────────────────────────

create table public.conteos_de_insumo (
  operacion_id     uuid          primary key,
  organizacion_id  uuid          not null,
  sucursal_id      uuid          not null,
  insumo_id        uuid          not null,
  empleado_id      uuid          not null,
  contado_en       timestamptz   not null,
  conto            numeric(14,4) not null check (conto >= 0),
  debia            numeric(14,4) not null,
  -- Como se contó: «2 cajas y 300 g».
  partes           jsonb         not null default '[]' check (jsonb_typeof(partes) = 'array'),
  costo_exacto_dmc bigint        check (costo_exacto_dmc >= 0),
  constraint conteos_operacion_misma_org foreign key (operacion_id, organizacion_id)
    references public.operaciones (id, organizacion_id) on delete cascade,
  constraint conteos_insumo_misma_org foreign key (insumo_id, organizacion_id)
    references public.insumos (id, organizacion_id) on delete cascade,
  constraint conteos_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint conteos_empleado_misma_org foreign key (empleado_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict
);

create index conteos_por_insumo on public.conteos_de_insumo (sucursal_id, insumo_id, contado_en desc);

comment on table public.operaciones is
  'Un hecho que mueve existencia o dinero. Con `deshace_id`, es el que deshace a otro. No se cambia ni se borra.';

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────

do $$
declare
  roles_publicos text;
  tabla text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated');

  foreach tabla in array array['operaciones', 'insumo_presentaciones', 'conteos_de_insumo'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;

  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    -- Una operación es rastro: se agrega y se lee. Por si el rol ya recibe permisos en todo lo nuevo, se le quitan.
    grant select, insert on table public.operaciones, public.conteos_de_insumo to morphiqpos_app;
    revoke update, delete on table public.operaciones, public.conteos_de_insumo from morphiqpos_app;
    grant select, insert, update, delete on table public.insumo_presentaciones to morphiqpos_app;
  end if;
end;
$$;
