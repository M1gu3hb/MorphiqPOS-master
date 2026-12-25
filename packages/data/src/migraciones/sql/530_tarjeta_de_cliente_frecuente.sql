-- 530 · La tarjeta de cliente frecuente: visitas o puntos, premios y canjes.
--
--   · fidelidad_programas    las reglas del negocio. Sin renglón, está apagada
--   · fidelidad_tarjetas     de quién es. La tarjeta es del negocio entero: sirve en todas sus sucursales
--   · fidelidad_movimientos  lo que pasó. El saldo es la suma: no se guarda, no se corrige encima y no se borra
--   · fidelidad_usados       una cuenta, una tarjeta; un premio, un canje. Es un candado: se quita al deshacer
--   · fidelidad_lecturas     un código leído: por tres minutos, para quien lo leyó
--
-- Sólo agrega. No usa ni toca `lealtad_movimientos` ni `lealtad_saldos` (088), que son del motor viejo.

create table public.fidelidad_programas (
  organizacion_id uuid        primary key references public.organizaciones (id) on delete cascade,
  programa        jsonb       not null check (jsonb_typeof(programa) = 'object'),
  -- Cuándo cambió la caducidad: a nadie se le vence antes de 30 días de eso.
  caduca_desde    timestamptz,
  version         integer     not null default 1 check (version >= 1),
  empleado_id     uuid        not null,
  updated_at      timestamptz not null default now(),
  foreign key (empleado_id, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict
);

create table public.fidelidad_tarjetas (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null references public.organizaciones (id) on delete cascade,
  -- Lo que dice su código, al azar. Con la llave del servidor sale el secreto que lo hace cambiar: aquí no se guarda.
  llave           text        check (llave ~ '^[0-9A-HJKMNP-TV-Z]{26}$'),
  nombre          text        check (length(btrim(nombre)) between 1 and 40),
  telefono        text        check (telefono ~ '^[2-9][0-9]{9}$'),
  -- Es de alguien del equipo: no se la puede sumar a sí mismo.
  empleado_id     uuid,
  -- El último código que se leyó: ése y los de antes ya no sirven.
  paso            bigint,
  created_at      timestamptz not null default now(),
  borrada_en      timestamptz,
  unique (id, organizacion_id),
  -- Borrarla es quitar quién era. Sus movimientos se quedan, porque cuadran las cuentas del negocio.
  constraint tarjeta_borrada_sin_datos check (
    case when borrada_en is null then num_nulls(llave, nombre, telefono) = 0
         else num_nonnulls(llave, nombre, telefono, empleado_id, paso) = 0 end),
  foreign key (empleado_id, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict
);
create unique index fidelidad_tarjetas_llave on public.fidelidad_tarjetas (llave);
create unique index fidelidad_tarjetas_telefono on public.fidelidad_tarjetas (organizacion_id, telefono);

create table public.fidelidad_movimientos (
  id               uuid        primary key default gen_random_uuid(),
  -- El orden en que se escribieron: los de un mismo momento comparten la hora.
  orden            bigint      not null generated always as identity,
  organizacion_id  uuid        not null,
  sucursal_id      uuid        not null,
  tarjeta_id       uuid        not null,
  que              text        not null check (que in ('visita', 'puntos', 'mano', 'gana', 'llena', 'canje', 'regresa',
                                                       'deshace', 'caduca')),
  -- Si juntaba visitas o puntos: no se mezclan.
  de               text        not null check (de in ('visitas', 'puntos')),
  cuanto           integer     not null,
  -- Los que salieron juntos llevan el del primero.
  grupo_id         uuid        not null,
  -- El que corrige o canjea.
  sobre_id         uuid,
  cuenta_id        uuid,
  -- De esa cuenta, lo que contó, y con qué regla: cambiarla después no cambia lo de antes.
  consumo_centavos bigint      check (consumo_centavos >= 0),
  regla            jsonb,
  premio           jsonb,
  motivo           text        check (length(btrim(motivo)) between 4 and 140),
  como             text        check (como in ('codigo', 'fijo', 'telefono', 'ticket')),
  -- Vacío: fue el cliente con su ticket, o caducó solo.
  empleado_id      uuid,
  -- Quién puso su PIN, si hizo falta.
  autoriza_id      uuid,
  dia              date        not null,
  created_at       timestamptz not null default now(),
  unique (id, organizacion_id),
  unique (id, tarjeta_id),
  constraint movimiento_con_lo_suyo check (case que
    when 'visita' then cuenta_id is not null and regla is not null and cuanto > 0
    when 'puntos' then cuenta_id is not null and regla is not null and cuanto > 0
    when 'mano'   then motivo is not null and cuanto > 0
    when 'gana'   then premio is not null and cuanto = 0
    when 'canje'  then premio is not null and cuanto <= 0
    when 'llena'  then cuanto < 0
    when 'caduca' then true
    else sobre_id is not null end),
  foreign key (tarjeta_id, organizacion_id) references public.fidelidad_tarjetas (id, organizacion_id) on delete restrict,
  foreign key (sucursal_id, organizacion_id) references public.sucursales (id, organizacion_id) on delete restrict,
  foreign key (sobre_id, tarjeta_id) references public.fidelidad_movimientos (id, tarjeta_id) on delete restrict,
  foreign key (cuenta_id, organizacion_id) references public.ordenes (id, organizacion_id) on delete restrict,
  foreign key (empleado_id, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict,
  foreign key (autoriza_id, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict
);
create index fidelidad_movimientos_por_tarjeta on public.fidelidad_movimientos (tarjeta_id, orden);
create index fidelidad_movimientos_por_negocio on public.fidelidad_movimientos (organizacion_id, orden desc);
create index fidelidad_movimientos_por_sobre on public.fidelidad_movimientos (sobre_id) where sobre_id is not null;
-- Nada se anula dos veces.
create unique index fidelidad_movimientos_se_anula_una_vez on public.fidelidad_movimientos (sobre_id)
  where que in ('regresa', 'deshace');

create table public.fidelidad_usados (
  -- La cuenta que ya sumó, o el premio ganado que ya se canjeó.
  cosa_id         uuid not null primary key,
  organizacion_id uuid not null,
  movimiento_id   uuid not null,
  foreign key (movimiento_id, organizacion_id)
    references public.fidelidad_movimientos (id, organizacion_id) on delete restrict
);

create table public.fidelidad_lecturas (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null,
  tarjeta_id      uuid        not null,
  empleado_id     uuid        not null,
  -- El del código que cambia. Vacío: se leyó el fijo, que no deja canjear.
  paso            bigint,
  vence_en        timestamptz not null,
  -- Con cuál se gastó: un código, un canje.
  canje_id        uuid,
  created_at      timestamptz not null default now(),
  foreign key (tarjeta_id, organizacion_id) references public.fidelidad_tarjetas (id, organizacion_id) on delete restrict,
  foreign key (empleado_id, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict,
  foreign key (canje_id, tarjeta_id) references public.fidelidad_movimientos (id, tarjeta_id) on delete restrict
);
create unique index fidelidad_lecturas_una_por_codigo on public.fidelidad_lecturas (tarjeta_id, paso);

do $$
declare
  tabla text;
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ') into roles_publicos
    from pg_roles where rolname in ('anon', 'authenticated');
  foreach tabla in array array['fidelidad_programas', 'fidelidad_tarjetas', 'fidelidad_movimientos', 'fidelidad_usados',
                               'fidelidad_lecturas'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update on table public.fidelidad_programas, public.fidelidad_tarjetas,
      public.fidelidad_lecturas to morphiqpos_app;
    -- Es el libro: sólo se agrega.
    grant select, insert on table public.fidelidad_movimientos to morphiqpos_app;
    revoke update, delete on table public.fidelidad_movimientos from morphiqpos_app;
    grant select, insert, delete on table public.fidelidad_usados to morphiqpos_app;
  end if;
end;
$$;
