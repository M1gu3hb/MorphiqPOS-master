-- 523 · La carta: medidas, lo que se agota de un grupo, dónde se prepara cada platillo y a cómo estaba.
--
-- Sólo agrega.
--   · producto_medidas        chico, grande, copa, botella: cada una con su precio y su parte de la receta
--   · precios_cambiados       a cómo estaba y a cómo quedó, para decirlo y para deshacerlo
--   · opcion_gasta            lo que una opción gasta de más, o deja de gastar, del inventario
--   · columnas nuevas         en productos, modificadores y sus opciones
--
-- Lo que se vende por peso se guarda donde lo guarda el motor viejo: en kilos o litros.

create table public.producto_medidas (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null,
  producto_id     uuid        not null,
  nombre          text        not null check (length(trim(nombre)) between 1 and 40),
  precio_centavos bigint      not null check (precio_centavos >= 0),
  -- 10000 es la receta completa; 15000, vez y media.
  receta_pb       integer     not null default 10000 check (receta_pb between 1 and 1000000),
  orden           smallint    not null default 0,
  activa          boolean     not null default true,
  created_at      timestamptz not null default now(),
  foreign key (producto_id, organizacion_id) references public.productos (id, organizacion_id) on delete cascade
);
create unique index producto_medidas_nombre on public.producto_medidas (producto_id, public.clave_texto(nombre)) where activa;

create table public.precios_cambiados (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null,
  producto_id     uuid        not null,
  -- Vacía: es el precio del platillo.
  medida_id       uuid        references public.producto_medidas (id) on delete cascade,
  -- Vacía: se cambió uno solo, en su ficha. Con ella, se deshacen todos juntos.
  operacion_id    uuid,
  antes_centavos  bigint      not null check (antes_centavos >= 0),
  ahora_centavos  bigint      not null check (ahora_centavos >= 0),
  created_at      timestamptz not null default now(),
  foreign key (producto_id, organizacion_id) references public.productos (id, organizacion_id) on delete cascade,
  foreign key (operacion_id, organizacion_id) references public.operaciones (id, organizacion_id) on delete restrict
);
create index precios_cambiados_por_producto on public.precios_cambiados (producto_id, created_at desc);
create index precios_cambiados_por_operacion on public.precios_cambiados (operacion_id) where operacion_id is not null;

create table public.opcion_gasta (
  opcion_id       uuid          not null references public.modificador_opciones (id) on delete cascade,
  insumo_id       uuid          not null,
  organizacion_id uuid          not null,
  -- Negativa: con esa opción se deja de gastar («sin aguacate»).
  cantidad        numeric(14,4) not null check (cantidad <> 0),
  primary key (opcion_id, insumo_id),
  foreign key (insumo_id, organizacion_id) references public.insumos (id, organizacion_id)
);
create index opcion_gasta_por_insumo on public.opcion_gasta (insumo_id);

alter table public.productos
  -- Sólo si va a otra estación que el resto de su parte de la carta.
  add column if not exists estacion_preparacion_id uuid,
  add column marcas text[] not null default '{}'
    check (marcas <@ array['popular', 'picante', 'vegetariano', 'nuevo']);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'productos_estacion_misma_org') then
    alter table public.productos add constraint productos_estacion_misma_org
      foreign key (estacion_preparacion_id, organizacion_id)
      references public.estaciones_preparacion (id, organizacion_id) on delete set null (estacion_preparacion_id);
  end if;
end;
$$;

alter table public.modificadores add column version integer not null default 1 check (version >= 1);
-- Se acabó por hoy, como `productos.agotado_hasta`.
alter table public.modificador_opciones add column agotada_hasta timestamptz;

do $$
declare
  tabla text;
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ') into roles_publicos
    from pg_roles where rolname in ('anon', 'authenticated');
  foreach tabla in array array['producto_medidas', 'precios_cambiados', 'opcion_gasta'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update on table public.producto_medidas to morphiqpos_app;
    -- Las que ya no van se apagan: hay cuentas que las nombran.
    revoke delete on table public.producto_medidas from morphiqpos_app;
    grant select, insert on table public.precios_cambiados to morphiqpos_app;
    revoke update, delete on table public.precios_cambiados from morphiqpos_app;
    grant select, insert, update, delete on table public.opcion_gasta to morphiqpos_app;
  end if;
end;
$$;
