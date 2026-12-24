-- 521 · La salsa se escribe una vez y va en muchos platillos.
--
--   · preparaciones             una salsa, una masa: cuánto sale de una tanda. No lleva existencia: al vender se
--                               gastan sus insumos
--   · preparacion_renglones     lo que lleva: insumos u otra preparación
--   · receta_preparaciones      las que lleva un platillo. Sus insumos siguen en `recetas`
--   · columnas nuevas           para cuántas porciones se escribió la receta, y las versiones del platillo
--
-- `cantidad` siempre es de UNA porción, en `recetas` y aquí: así la lee también el motor viejo. Lo que se tecleó
-- queda en `cantidad_capturada`. El motor viejo no ve las preparaciones de un platillo.
--
-- Sólo agrega: tablas nuevas y columnas con valor de fábrica.

create table public.preparaciones (
  id              uuid          primary key default gen_random_uuid(),
  organizacion_id uuid          not null references public.organizaciones (id) on delete cascade,
  nombre          text          not null check (length(btrim(nombre)) between 1 and 80),
  unidad_base     text          not null check (unidad_base in ('g', 'ml', 'pieza')),
  rinde           numeric(14,4) not null check (rinde > 0),
  activa          boolean       not null default true,
  version         integer       not null default 1,
  created_at      timestamptz   not null default now(),
  updated_at      timestamptz   not null default now(),
  unique (id, organizacion_id)
);

create unique index preparaciones_nombre_unico
  on public.preparaciones (organizacion_id, public.clave_texto(nombre)) where activa;

create trigger preparaciones_tocar_updated_at
  before update on public.preparaciones for each row execute function public.tocar_updated_at();

create table public.preparacion_renglones (
  id              uuid          primary key default gen_random_uuid(),
  organizacion_id uuid          not null,
  preparacion_id  uuid          not null,
  insumo_id       uuid,
  lleva_id        uuid,
  cantidad        numeric(14,4) not null check (cantidad > 0),
  merma_bp        integer       not null default 0 check (merma_bp between 0 and 9900),
  orden           smallint      not null default 0,
  constraint preparacion_lleva_una_cosa check (num_nonnulls(insumo_id, lleva_id) = 1),
  constraint preparacion_no_se_lleva_sola check (lleva_id is distinct from preparacion_id),
  unique (preparacion_id, insumo_id),
  unique (preparacion_id, lleva_id),
  constraint preparacion_renglones_misma_org foreign key (preparacion_id, organizacion_id)
    references public.preparaciones (id, organizacion_id) on delete cascade,
  constraint preparacion_renglones_insumo_misma_org foreign key (insumo_id, organizacion_id)
    references public.insumos (id, organizacion_id) on delete restrict,
  constraint preparacion_renglones_lleva_misma_org foreign key (lleva_id, organizacion_id)
    references public.preparaciones (id, organizacion_id) on delete restrict
);

create index preparacion_renglones_por_insumo on public.preparacion_renglones (insumo_id) where insumo_id is not null;

create table public.receta_preparaciones (
  id                 uuid          primary key default gen_random_uuid(),
  organizacion_id    uuid          not null,
  producto_id        uuid          not null,
  preparacion_id     uuid          not null,
  cantidad           numeric(14,4) not null check (cantidad > 0),
  cantidad_capturada numeric(14,4) not null check (cantidad_capturada > 0),
  merma_bp           integer       not null default 0 check (merma_bp between 0 and 9900),
  -- Vacío: siempre. Como en `recetas`.
  aplica_canal       text[]        check (aplica_canal <@ array['aqui', 'llevar', 'plataforma', 'anticipado']),
  orden              smallint      not null default 0,
  unique (producto_id, preparacion_id),
  constraint receta_preparaciones_producto_misma_org foreign key (producto_id, organizacion_id)
    references public.productos (id, organizacion_id) on delete cascade,
  constraint receta_preparaciones_misma_org foreign key (preparacion_id, organizacion_id)
    references public.preparaciones (id, organizacion_id) on delete restrict
);

create index receta_preparaciones_por_preparacion on public.receta_preparaciones (preparacion_id);

alter table public.recetas
  add column orden smallint not null default 0;

alter table public.productos
  add column receta_rinde   numeric(14,4) not null default 1 check (receta_rinde > 0),
  add column receta_version integer       not null default 1,
  add column version        integer       not null default 1;

comment on column public.productos.receta_rinde is 'Para cuántas porciones se escribió la receta. Sus cantidades ya son de una.';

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

  foreach tabla in array array['preparaciones', 'preparacion_renglones', 'receta_preparaciones'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
    if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
      execute format('grant select, insert, update, delete on table public.%I to morphiqpos_app', tabla);
    end if;
  end loop;
end;
$$;
