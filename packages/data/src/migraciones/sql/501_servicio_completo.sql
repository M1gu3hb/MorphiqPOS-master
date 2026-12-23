-- 501 · Lo que un servicio completo necesita guardar y la base no tenía dónde.
--
--   · reservas_mesa            la mesa apartada para alguien, en su día de trabajo
--   · mesas_fuera_de_servicio  la mesa que no se puede usar, y por qué
--   · partes_cuenta            las partes de una cuenta dividida, que se cobran una por una
--   · cortes_corregidos        el corte tal como estaba antes de reabrirlo
--   · propinas_entregadas      de qué pagos era cada propina que se le entregó al equipo
--   · columnas nuevas          la ronda de cocina, la cortesía de un platillo, el descuento de la cuenta y
--                              quién lo autorizó, de qué pago es una devolución y qué movimiento se deshizo
--
-- Sólo agrega: tablas nuevas y columnas nulas o con valor de fábrica. El motor viejo no las conoce y
-- sigue escribiendo igual.

-- ── Reservas ────────────────────────────────────────────────────────────────

create table public.reservas_mesa (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null,
  sucursal_id     uuid        not null,
  mesa_id         uuid        not null,
  -- El día de trabajo: las 00:30 de esta noche son todavía de hoy.
  dia             date        not null,
  hora            text        not null check (hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  nombre          text        not null check (length(btrim(nombre)) between 1 and 80),
  personas        smallint    not null check (personas > 0),
  estado          text        not null default 'apartada'
                              check (estado in ('apartada', 'sentada', 'cancelada')),
  empleado_id     uuid        not null,
  creada_en       timestamptz not null default now(),
  cerrada_en      timestamptz,
  constraint reserva_cerrada_con_fecha check ((estado = 'apartada') = (cerrada_en is null)),
  constraint reservas_mesa_misma_org foreign key (mesa_id, organizacion_id)
    references public.mesas (id, organizacion_id) on delete cascade,
  constraint reservas_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint reservas_empleado_misma_org foreign key (empleado_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict
);

create unique index reservas_una_por_mesa_y_dia
  on public.reservas_mesa (mesa_id, dia) where estado = 'apartada';

-- ── Fuera de servicio ───────────────────────────────────────────────────────

create table public.mesas_fuera_de_servicio (
  id                  uuid        primary key default gen_random_uuid(),
  organizacion_id     uuid        not null,
  sucursal_id         uuid        not null,
  mesa_id             uuid        not null,
  motivo              text        not null check (length(btrim(motivo)) between 3 and 200),
  empleado_id         uuid        not null,
  desde               timestamptz not null default now(),
  hasta               timestamptz,
  empleado_regresa_id uuid,
  constraint fuera_regresa_con_quien check ((hasta is null) = (empleado_regresa_id is null)),
  constraint fuera_mesa_misma_org foreign key (mesa_id, organizacion_id)
    references public.mesas (id, organizacion_id) on delete cascade,
  constraint fuera_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint fuera_empleado_misma_org foreign key (empleado_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict,
  constraint fuera_regresa_misma_org foreign key (empleado_regresa_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete restrict
);

create unique index fuera_una_por_mesa
  on public.mesas_fuera_de_servicio (mesa_id) where hasta is null;

-- ── Cuenta dividida ─────────────────────────────────────────────────────────

-- La cuenta sigue siendo una, con un solo folio: lo que se parte es lo que paga cada quien.
create table public.partes_cuenta (
  orden_id        uuid     not null,
  indice          smallint not null check (indice > 0),
  organizacion_id uuid     not null,
  total_centavos  bigint   not null check (total_centavos >= 0),
  pagada_en       timestamptz,
  primary key (orden_id, indice),
  constraint partes_orden_misma_org foreign key (orden_id, organizacion_id)
    references public.ordenes (id, organizacion_id) on delete cascade
);

alter table public.pagos
  add column parte smallint check (parte > 0);

-- ── Cocina, cortesías y descuento ───────────────────────────────────────────

alter table public.comandas
  add column ronda integer check (ronda > 0);

alter table public.orden_lineas
  add column cortesia_motivo text,
  add column cortesia_autoriza_id uuid references public.empleos (id) on delete restrict,
  add column cortesia_en timestamptz,
  add constraint orden_linea_cortesia_completa check (
    (cortesia_motivo is null) = (cortesia_autoriza_id is null)
    and (cortesia_motivo is null) = (cortesia_en is null)
  ),
  add constraint orden_linea_cortesia_no_suma check (cortesia_motivo is null or total_centavos = 0);

-- Lo cancelado de una semana, para el corte, sin recorrer todo lo que se ha vendido.
create index orden_lineas_anuladas
  on public.orden_lineas (organizacion_id, anulada_en) where anulada_en is not null;

alter table public.ordenes
  add column descuento_tipo text check (descuento_tipo in ('porcentaje', 'monto')),
  -- En puntos base si es porcentaje; en centavos si es monto.
  add column descuento_valor bigint check (descuento_valor > 0),
  add column descuento_motivo text,
  add column descuento_pide_id uuid references public.empleos (id) on delete restrict,
  add column descuento_autoriza_id uuid references public.empleos (id) on delete restrict,
  add constraint orden_descuento_completo check (
    (descuento_tipo is null) = (descuento_valor is null)
    and (descuento_tipo is null) = (descuento_motivo is null)
    and (descuento_tipo is null) = (descuento_pide_id is null)
    and (descuento_tipo is null) = (descuento_autoriza_id is null)
  ),
  add constraint orden_descuento_hasta_cien check (
    descuento_tipo is distinct from 'porcentaje' or descuento_valor <= 10000
  );

-- ── Caja ────────────────────────────────────────────────────────────────────

-- `monto_centavos` sigue siendo todo lo que se devolvió; `propina_centavos` dice cuánto de eso era propina,
-- y `propina_entregada_centavos`, cuánta de esa propina ya se le había entregado al equipo: salió dos veces.
alter table public.devoluciones
  add column propina_centavos bigint not null default 0,
  add column propina_entregada_centavos bigint not null default 0,
  add column pago_id uuid references public.pagos (id) on delete restrict,
  add column autoriza_id uuid references public.empleos (id) on delete restrict,
  add constraint devolucion_propina_cabe check (propina_centavos between 0 and monto_centavos),
  add constraint devolucion_propina_entregada_cabe
    check (propina_entregada_centavos between 0 and propina_centavos);

-- Un pago se devuelve una sola vez, aunque lo pidan dos aparatos.
create unique index devoluciones_una_por_pago
  on public.devoluciones (pago_id) where pago_id is not null;

alter table public.movimientos_caja
  add column deshace_id uuid references public.movimientos_caja (id) on delete restrict,
  add column autoriza_id uuid references public.empleos (id) on delete restrict;

create unique index movimientos_caja_se_deshace_una_vez
  on public.movimientos_caja (deshace_id) where deshace_id is not null;

-- Cada entrega se apunta a los pagos de donde salió esa propina. Así, al cancelar un cobro se sabe si la suya
-- ya se había entregado, y nunca se le descuenta a la de otra mesa. Si se borra el pago, se va con él.
create table public.propinas_entregadas (
  id               uuid        primary key default gen_random_uuid(),
  organizacion_id  uuid        not null references public.organizaciones (id) on delete restrict,
  pago_id          uuid        not null references public.pagos (id) on delete cascade,
  -- La salida de la caja. Vacío: la entregó el motor viejo, que no anota de qué cuenta era.
  movimiento_id    uuid        references public.movimientos_caja (id) on delete cascade,
  monto_centavos   bigint      not null check (monto_centavos > 0),
  creada_en        timestamptz not null default now()
);

create index propinas_entregadas_por_pago on public.propinas_entregadas (pago_id);
create index propinas_entregadas_por_movimiento on public.propinas_entregadas (movimiento_id);

-- Para saber qué se debe sin sumar todas las propinas de la historia cada vez que se ve la caja.
alter table public.pagos
  -- Cuándo se terminó de entregar su propina. Vacío: se debe toda o una parte.
  add column propina_entregada_en timestamptz;

create index pagos_propina_por_entregar
  on public.pagos (organizacion_id, created_at)
  where propina_centavos > 0 and propina_entregada_en is null;

create table public.cortes_corregidos (
  id                          uuid        primary key default gen_random_uuid(),
  organizacion_id             uuid        not null,
  sesion_caja_id              uuid        not null,
  -- El corte como se había cerrado.
  cerrada_en                  timestamptz not null,
  empleado_cierra_id          uuid        not null references public.empleos (id) on delete restrict,
  efectivo_esperado_centavos  bigint      not null,
  efectivo_contado_centavos   bigint      not null,
  efectivo_retirado_centavos  bigint      not null,
  piezas                      jsonb       not null default '[]',
  -- Quién lo reabrió, con el PIN de quién y para qué.
  reabierta_en                timestamptz not null default now(),
  empleado_reabre_id          uuid        not null references public.empleos (id) on delete restrict,
  autoriza_id                 uuid        not null references public.empleos (id) on delete restrict,
  motivo                      text        not null check (length(btrim(motivo)) between 3 and 200),
  constraint cortes_corregidos_caja_misma_org foreign key (sesion_caja_id, organizacion_id)
    references public.sesiones_caja (id, organizacion_id) on delete restrict
);

create index cortes_corregidos_por_caja
  on public.cortes_corregidos (sesion_caja_id, reabierta_en);

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────

do $$
declare
  t text;
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated');

  foreach t in array array[
    'reservas_mesa', 'mesas_fuera_de_servicio', 'partes_cuenta', 'cortes_corregidos', 'propinas_entregadas'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', t, roles_publicos);
    end if;
    if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
      execute format('grant select, insert, update, delete on table public.%I to morphiqpos_app', t);
    end if;
  end loop;

  -- El cierre que se corrigió y la propina que se entregó son el rastro: ni se cambian ni se borran.
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    revoke update, delete on table public.cortes_corregidos, public.propinas_entregadas from morphiqpos_app;
  end if;
end;
$$;
