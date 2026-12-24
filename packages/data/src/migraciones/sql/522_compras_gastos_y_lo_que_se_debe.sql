-- 522 · La nota del proveedor, el gasto y lo que se debe.
--
--   · compras y gastos     de qué operación son, cuándo vencen, su foto y, la compra, su descuento
--   · categorias_de_gasto  las que escribe el negocio. Las siete del motor viejo no se le pueden agregar
--   · gastos_fijos         renta, luz, gas: cuándo tocan y cuánto fue la última vez
--   · pagos_de_papeles     cada peso que se pagó de una compra o de un gasto, y de dónde salió
--
-- Lo que se debe no se guarda: es el total de la nota menos sus pagos que siguen en pie. Un saldo aparte se
-- descuadra. Por eso no se usa `documentos_por_pagar` del motor viejo, que además exige proveedor y folio.
--
-- Sólo agrega. Lo del motor viejo se queda sin operación, y de eso no se cobra deuda aquí.

alter table public.compras
  add column operacion_id       uuid,
  add column descuento_centavos bigint not null default 0 check (descuento_centavos >= 0),
  add column vence_en           date,
  add column foto               text check (length(btrim(foto)) between 1 and 500),
  add constraint compras_operacion_misma_org foreign key (operacion_id, organizacion_id)
    references public.operaciones (id, organizacion_id) on delete restrict;

create unique index compras_una_por_operacion on public.compras (operacion_id) where operacion_id is not null;
create index compras_por_proveedor on public.compras (organizacion_id, proveedor_id, fecha desc);

-- `cantidad_capturada` son cuántas llegaron, `unidad_capturada` cómo se llama y `equivalencia` lo que trae una.
alter table public.compra_lineas
  add column presentacion_id uuid references public.insumo_presentaciones (id) on delete set null;

create table public.categorias_de_gasto (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null references public.organizaciones (id) on delete cascade,
  nombre          text        not null check (length(btrim(nombre)) between 1 and 40),
  activa          boolean     not null default true,
  created_at      timestamptz not null default now(),
  unique (id, organizacion_id)
);

create unique index categorias_de_gasto_sin_repetir
  on public.categorias_de_gasto (organizacion_id, lower(btrim(nombre))) where activa;

create table public.gastos_fijos (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null,
  sucursal_id     uuid        not null,
  concepto        text        not null check (length(btrim(concepto)) between 1 and 80),
  categoria_id    uuid,
  ultimo_centavos bigint      check (ultimo_centavos > 0),
  cada            text        not null check (cada in ('semana', 'mes')),
  -- 1 lunes … 7 domingo, o el día del mes. El 31 de un mes corto es su último día.
  dia             smallint    not null,
  activo          boolean     not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, organizacion_id),
  constraint gasto_fijo_dia_valido check (dia between 1 and case cada when 'semana' then 7 else 31 end),
  constraint gastos_fijos_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint gastos_fijos_categoria_misma_org foreign key (categoria_id, organizacion_id)
    references public.categorias_de_gasto (id, organizacion_id) on delete restrict
);

create index gastos_fijos_por_sucursal on public.gastos_fijos (sucursal_id) where activo;

alter table public.gastos
  add column operacion_id uuid,
  add column categoria_id uuid,
  add column fijo_id      uuid,
  add column vence_en     date,
  add column foto         text check (length(btrim(foto)) between 1 and 500),
  add constraint gastos_id_org_unica unique (id, organizacion_id),
  add constraint gastos_operacion_misma_org foreign key (operacion_id, organizacion_id)
    references public.operaciones (id, organizacion_id) on delete restrict,
  add constraint gastos_categoria_misma_org foreign key (categoria_id, organizacion_id)
    references public.categorias_de_gasto (id, organizacion_id) on delete restrict,
  add constraint gastos_fijo_misma_org foreign key (fijo_id, organizacion_id)
    references public.gastos_fijos (id, organizacion_id) on delete restrict;

create unique index gastos_uno_por_operacion on public.gastos (operacion_id) where operacion_id is not null;
create index gastos_por_fijo on public.gastos (fijo_id, fecha desc) where fijo_id is not null;

create table public.pagos_de_papeles (
  id                 uuid        primary key default gen_random_uuid(),
  organizacion_id    uuid        not null,
  -- La que lo pagó: la misma compra, o un pago de después. Deshecha ésa, este pago ya no cuenta.
  operacion_id       uuid        not null,
  compra_id          uuid,
  gasto_id           uuid,
  forma              text        not null check (forma in ('efectivo', 'transferencia', 'tarjeta', 'de_su_bolsa')),
  centavos           bigint      not null check (centavos > 0),
  -- El efectivo salió de una caja y se ve en su corte. Un pago a varias notas es un solo movimiento.
  movimiento_caja_id uuid        references public.movimientos_caja (id) on delete restrict,
  referencia         text        check (length(btrim(referencia)) between 1 and 80),
  quien              text        check (length(btrim(quien)) between 1 and 80),
  created_at         timestamptz not null default now(),
  constraint pago_de_un_papel check (num_nonnulls(compra_id, gasto_id) = 1),
  constraint pago_en_efectivo_sale_de_una_caja check ((forma = 'efectivo') = (movimiento_caja_id is not null)),
  constraint pago_de_su_bolsa_dice_quien check ((forma = 'de_su_bolsa') = (quien is not null)),
  constraint pagos_de_papeles_operacion_misma_org foreign key (operacion_id, organizacion_id)
    references public.operaciones (id, organizacion_id) on delete restrict,
  constraint pagos_de_papeles_compra_misma_org foreign key (compra_id, organizacion_id)
    references public.compras (id, organizacion_id) on delete restrict,
  constraint pagos_de_papeles_gasto_misma_org foreign key (gasto_id, organizacion_id)
    references public.gastos (id, organizacion_id) on delete restrict
);

create index pagos_de_papeles_por_operacion on public.pagos_de_papeles (operacion_id);
create index pagos_de_papeles_por_compra on public.pagos_de_papeles (compra_id) where compra_id is not null;
create index pagos_de_papeles_por_gasto on public.pagos_de_papeles (gasto_id) where gasto_id is not null;
create index pagos_de_papeles_por_movimiento
  on public.pagos_de_papeles (movimiento_caja_id) where movimiento_caja_id is not null;

alter table public.proveedores add column version integer not null default 1 check (version >= 1);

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

  foreach tabla in array array['categorias_de_gasto', 'gastos_fijos', 'pagos_de_papeles'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;

  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update on table public.categorias_de_gasto, public.gastos_fijos to morphiqpos_app;
    -- Un pago no se cambia ni se borra: se deshace con su operación.
    grant select, insert on table public.pagos_de_papeles to morphiqpos_app;
    revoke update, delete on table public.pagos_de_papeles from morphiqpos_app;
  end if;
end;
$$;
