-- 532 · Reservar en línea: lo que el negocio eligió, las reservas y qué mesa ocupan.
--
--   · reservas_ajustes    cómo trabaja cada sucursal y si está abierta. Sin renglón, apagada
--   · reservas_personas   de un teléfono en ese negocio: cuántas veces vino, cuántas faltó y si está bloqueado. Sin el número
--   · reservas_linea      las reservas
--   · reservas_ocupa      qué mesa ocupan, de cuarto en cuarto de hora. Es un candado: de dos al mismo tiempo, gana una
--
-- Sólo agrega. `reservas_mesa` (501), la que apunta el equipo, no cambia. Ninguna ruta pública usa esto todavía.

create table public.reservas_ajustes (
  sucursal_id     uuid        primary key,
  organizacion_id uuid        not null,
  estado          text        not null default 'apagada' check (estado in ('apagada', 'publicada', 'pausada')),
  -- Nula: nunca se ha publicado, y su página contesta igual que una que no existe.
  publicada_en    timestamptz,
  ajustes         jsonb       not null check (jsonb_typeof(ajustes) = 'object'),
  version         integer     not null default 1 check (version >= 1),
  empleado_id     uuid        not null,
  updated_at      timestamptz not null default now(),
  check (estado = 'apagada' or publicada_en is not null),
  foreign key (sucursal_id, organizacion_id) references public.sucursales (id, organizacion_id) on delete cascade,
  foreign key (empleado_id, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict
);

create table public.reservas_personas (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null references public.organizaciones (id) on delete cascade,
  telefono_huella text        not null check (length(telefono_huella) = 64),
  visitas         integer     not null default 0 check (visitas >= 0),
  faltas          integer     not null default 0 check (faltas >= 0),
  -- La última vez que vino, faltó o se le bloqueó: las faltas se olvidan al año.
  ultima_en       timestamptz not null default now(),
  bloqueada_en    timestamptz,
  bloqueada_por   uuid,
  -- El bloqueo vale en todo el negocio; de quién es sólo se ve en la sucursal donde se puso.
  bloqueada_sucursal_id uuid,
  unique (organizacion_id, telefono_huella),
  unique (id, organizacion_id),
  check (num_nulls(bloqueada_en, bloqueada_por, bloqueada_sucursal_id) in (0, 3)),
  foreign key (bloqueada_por, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict,
  foreign key (bloqueada_sucursal_id, organizacion_id) references public.sucursales (id, organizacion_id) on delete restrict
);

create table public.reservas_linea (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null,
  sucursal_id     uuid        not null,
  -- Lo que se dice en la puerta. Sin las letras y números que se confunden.
  folio           text        not null check (folio ~ '^[2-9A-HJKMNP-Z]{7}$'),
  estado          text        not null check (estado in ('por-pagar', 'por-contestar', 'confirmada', 'sentada', 'no-llego',
                                                         'cancelada', 'rechazada')),
  -- El día de trabajo y sus minutos: las 00:30 de esa noche son el 1470.
  dia             date        not null,
  desde           smallint    not null check (desde between 0 and 2880 and desde % 15 = 0),
  hasta           smallint    not null check (hasta % 15 = 0),
  inicia          timestamptz not null,
  personas        smallint    not null check (personas between 1 and 20),
  zona_id         uuid,
  mesa_id         uuid,
  la_eligio       boolean     not null default false,
  persona_id      uuid        not null,
  nombre          text        check (length(btrim(nombre)) between 1 and 60),
  telefono        text        check (telefono ~ '^[2-9][0-9]{9}$'),
  respuestas      jsonb       not null default '{}' check (jsonb_typeof(respuestas) = 'object'),
  -- Lo que se le pidió y cómo se cancela, tal como se le dijo ese día.
  pide            jsonb       not null check (jsonb_typeof(pide) = 'object'),
  cancela         jsonb       not null check (jsonb_typeof(cancela) = 'object'),
  -- Hasta cuándo se le espera, si falta contestar o pagar. Pasada, ya no cuenta para nadie aunque siga escrita.
  vence_en        timestamptz,
  cambios         smallint    not null default 0 check (cambios >= 0),
  -- Sube al quitarle el enlace a quien lo tenga: la llave de antes ya no abre.
  vuelta          smallint    not null default 1 check (vuelta >= 1),
  -- Repetida la petición, es la misma reserva.
  intento_huella  text        not null check (length(intento_huella) = 64),
  -- La del último cambio: repetido, no la cambia dos veces.
  cambio_huella   text        check (length(cambio_huella) = 64),
  -- Qué aviso de privacidad vio.
  aviso           text        not null check (length(aviso) between 1 and 40),
  -- La cuenta en que se sentó.
  cuenta_id       uuid,
  -- Se sentó en otra mesa: `mesa_id` sigue siendo la suya, por si se levanta.
  sentada_en      uuid,
  -- Ya estaban en esa cuenta cuando se dijo que eran ellos: levantarla no les quita la mesa.
  ya_estaban      boolean     not null default false,
  creada_en       timestamptz not null default now(),
  borrada_en      timestamptz,
  unique (id, organizacion_id),
  unique (organizacion_id, intento_huella),
  check (hasta > desde),
  check ((vence_en is not null) = (estado in ('por-pagar', 'por-contestar'))),
  check (estado = 'sentada' or (sentada_en is null and not ya_estaban)),
  -- Borrarla es quitar quién era. Quedan el día, las personas y el dinero.
  constraint reserva_borrada_sin_datos check (
    case when borrada_en is null then num_nulls(nombre, telefono) = 0
         else num_nonnulls(nombre, telefono) = 0 and respuestas = '{}' end),
  foreign key (sucursal_id, organizacion_id) references public.sucursales (id, organizacion_id) on delete restrict,
  foreign key (zona_id, organizacion_id) references public.zonas (id, organizacion_id) on delete restrict,
  foreign key (mesa_id, organizacion_id) references public.mesas (id, organizacion_id) on delete restrict,
  foreign key (sentada_en, organizacion_id) references public.mesas (id, organizacion_id) on delete restrict,
  foreign key (persona_id, organizacion_id) references public.reservas_personas (id, organizacion_id) on delete restrict,
  foreign key (cuenta_id, organizacion_id) references public.ordenes (id, organizacion_id) on delete restrict
);
create unique index reservas_linea_folio on public.reservas_linea (sucursal_id, folio) where borrada_en is null;
create index reservas_linea_por_dia on public.reservas_linea (sucursal_id, dia, desde);
create index reservas_linea_por_persona on public.reservas_linea (persona_id, dia desc);
create index reservas_linea_recientes on public.reservas_linea (sucursal_id, creada_en);
create index reservas_linea_por_contestar on public.reservas_linea (sucursal_id, vence_en) where estado = 'por-contestar';
create index reservas_linea_por_borrar on public.reservas_linea (dia) where borrada_en is null;

create table public.reservas_ocupa (
  mesa_id         uuid     not null,
  dia             date     not null,
  -- El cuarto de hora de verdad, no el del día de trabajo: la 01:00 de la noche del 4 es el cuarto 4 del día 5.
  cuarto          smallint not null check (cuarto between 0 and 95),
  organizacion_id uuid     not null,
  reserva_id      uuid     not null,
  primary key (mesa_id, dia, cuarto),
  foreign key (mesa_id, organizacion_id) references public.mesas (id, organizacion_id) on delete restrict,
  foreign key (reserva_id, organizacion_id) references public.reservas_linea (id, organizacion_id) on delete cascade
);
create index reservas_ocupa_por_reserva on public.reservas_ocupa (reserva_id);

do $$
declare
  tabla text;
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ') into roles_publicos
    from pg_roles where rolname in ('anon', 'authenticated');
  foreach tabla in array array['reservas_ajustes', 'reservas_personas', 'reservas_linea', 'reservas_ocupa'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update on table public.reservas_ajustes, public.reservas_personas, public.reservas_linea
      to morphiqpos_app;
    -- Una reserva no se borra: se le quita quién era.
    revoke delete on table public.reservas_ajustes, public.reservas_personas, public.reservas_linea from morphiqpos_app;
    grant select, insert, delete on table public.reservas_ocupa to morphiqpos_app;
  end if;
end;
$$;
