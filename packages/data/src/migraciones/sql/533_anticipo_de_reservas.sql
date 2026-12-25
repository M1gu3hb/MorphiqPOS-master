-- 533 · El anticipo y la garantía de una reserva en línea.
--
--   · reservas_pagos        cada cobro que se abrió y en qué va. Su id es la referencia que se le da al proveedor
--                           y `corte_id` es el corte en que salió, si se quedó en la casa: sale en uno solo
--   · reservas_avisos_pago  lo que dijo el proveedor, tal como se leyó. El que llega antes de saber de qué pago es, espera aquí
--
-- La tarjeta se escribe en la página del proveedor: aquí nunca entra un número. Sólo agrega.

create table public.reservas_pagos (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null,
  reserva_id      uuid        not null,
  tipo            text        not null check (tipo in ('anticipo', 'garantia')),
  con             text        not null check (con in ('tarjeta', 'transferencia')),
  -- Lo que se pidió. Lo pone el servidor.
  centavos        integer     not null check (centavos between 1 and 1000000),
  -- Lo que de verdad llegó, si llegó otra cosa: es lo único que se puede devolver.
  llego_centavos  integer     check (llego_centavos >= 0),
  estado          text        not null default 'abierto' check (estado in
                    ('abierto', 'cerrado', 'no-paso', 'pagado', 'guardada', 'suelta', 'por-devolver', 'devuelto', 'por-cobrar',
                     'cobrado', 'raro', 'atorado')),
  -- Lo que el proveedor no pudo hacer, para volver a pedírselo.
  falta           text        check (falta in ('devolver', 'cobrar')),
  -- Cómo le puso el proveedor. Nulo hasta que contesta.
  suyo            text        check (length(suyo) between 1 and 200),
  -- No llegó, o canceló tarde, y ya salió en ese corte.
  corte_id        uuid,
  creado_en       timestamptz not null default now(),
  cambiado_en     timestamptz not null default now(),
  unique (id, organizacion_id),
  unique (organizacion_id, suyo),
  check ((falta is not null) = (estado = 'atorado')),
  check (tipo = 'anticipo' or con = 'tarjeta'),
  -- Lo que ya salió como dinero que se queda no se devuelve ni se cobra otra vez.
  check (corte_id is null or estado in ('pagado', 'cobrado')),
  foreign key (corte_id, organizacion_id) references public.sesiones_caja (id, organizacion_id) on delete restrict,
  foreign key (reserva_id, organizacion_id) references public.reservas_linea (id, organizacion_id) on delete restrict
);
-- De una reserva, un solo cobro abierto a la vez.
create unique index reservas_pagos_un_abierto on public.reservas_pagos (reserva_id) where estado = 'abierto';
create index reservas_pagos_por_reserva on public.reservas_pagos (reserva_id, creado_en);
create index reservas_pagos_por_mover on public.reservas_pagos (organizacion_id, cambiado_en)
  where estado in ('por-devolver', 'por-cobrar');
create index reservas_pagos_por_corte on public.reservas_pagos (corte_id) where corte_id is not null;
create index reservas_pagos_sin_corte on public.reservas_pagos (organizacion_id) where corte_id is null and estado in ('pagado', 'cobrado');
create index reservas_pagos_por_revisar on public.reservas_pagos (organizacion_id) where estado in ('raro', 'atorado');

create table public.reservas_avisos_pago (
  organizacion_id uuid        not null references public.organizaciones (id) on delete cascade,
  -- El del proveedor: repetido, no entra dos veces.
  evento          text        not null check (length(evento) between 1 and 200),
  referencia      uuid,
  suyo            text        not null check (length(suyo) between 1 and 200),
  que             text        not null check (que in ('pagado', 'guardada', 'no-paso')),
  centavos        integer     not null check (centavos >= 0),
  recibido_en     timestamptz not null,
  aplicado_en     timestamptz,
  primary key (organizacion_id, evento)
);
create index reservas_avisos_pago_sueltos on public.reservas_avisos_pago (organizacion_id, recibido_en) where aplicado_en is null;

do $$
declare
  tabla text;
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ') into roles_publicos
    from pg_roles where rolname in ('anon', 'authenticated');
  foreach tabla in array array['reservas_pagos', 'reservas_avisos_pago'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update on table public.reservas_pagos, public.reservas_avisos_pago to morphiqpos_app;
    revoke delete on table public.reservas_pagos, public.reservas_avisos_pago from morphiqpos_app;
  end if;
end;
$$;
