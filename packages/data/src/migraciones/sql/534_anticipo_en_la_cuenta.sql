-- 534 · El anticipo de una reserva entra a la cuenta de su mesa.
--
--   · reservas_anticipos   de qué reserva es, en qué cuenta está, cuánto entró y cuánto se usó. Uno por reserva: la misma
--                          reserva no paga dos cuentas
--   · pagos, devoluciones  su forma se llama `anticipo`. Es venta, pero no entra en ningún cajón ni en la terminal
--
-- Mientras la cuenta sigue abierta baja lo que falta por cobrar; al cerrarla se guarda como un pago más, por lo que de verdad
-- pagó. Lo que sobra no se regresa solo: queda aquí hasta que gerencia lo resuelve. Sólo agrega.

create table public.reservas_anticipos (
  reserva_id      uuid        primary key,
  organizacion_id uuid        not null,
  sucursal_id     uuid        not null,
  -- Nula: se había sentado y se levantó. Vuelve a entrar cuando se siente otra vez.
  orden_id        uuid,
  centavos        integer     not null check (centavos > 0),
  puesto_en       timestamptz not null,
  -- Nulo mientras la cuenta sigue abierta. Cero: no pagó nada de ella.
  usado_centavos  integer     check (usado_centavos between 0 and centavos),
  cerrado_en      timestamptz,
  resuelto_en     timestamptz,
  resolvio_id     uuid,
  nota            text        check (length(nota) between 4 and 200),
  check ((usado_centavos is null) = (cerrado_en is null)),
  check (usado_centavos is null or orden_id is not null),
  check (resuelto_en is null or (usado_centavos is not null and resolvio_id is not null and nota is not null)),
  foreign key (reserva_id, organizacion_id) references public.reservas_linea (id, organizacion_id) on delete restrict,
  foreign key (orden_id) references public.ordenes (id) on delete restrict,
  foreign key (sucursal_id) references public.sucursales (id) on delete cascade,
  foreign key (resolvio_id) references public.empleos (id) on delete restrict
);
create index reservas_anticipos_por_cuenta on public.reservas_anticipos (orden_id) where orden_id is not null;
create index reservas_anticipos_por_resolver on public.reservas_anticipos (sucursal_id, cerrado_en)
  where resuelto_en is null and usado_centavos is not null and usado_centavos < centavos;

alter table public.pagos drop constraint pagos_metodo_check;
alter table public.pagos
  add constraint pagos_metodo_check check (
    metodo in ('efectivo', 'tarjeta', 'transferencia', 'fiado', 'puntos', 'monedero', 'credito', 'anticipo')
  );
alter table public.devoluciones drop constraint devoluciones_metodo_check;
alter table public.devoluciones
  add constraint devoluciones_metodo_check check (
    metodo in ('efectivo', 'tarjeta', 'transferencia', 'fiado', 'credito', 'anticipo')
  );

do $$
declare
  roles_publicos text;
begin
  alter table public.reservas_anticipos enable row level security;
  alter table public.reservas_anticipos force row level security;
  select string_agg(quote_ident(rolname), ', ') into roles_publicos
    from pg_roles where rolname in ('anon', 'authenticated');
  if roles_publicos is not null then
    execute format('revoke all privileges on table public.reservas_anticipos from %s', roles_publicos);
  end if;
  if exists (select 1 from pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update on table public.reservas_anticipos to morphiqpos_app;
    revoke delete on table public.reservas_anticipos from morphiqpos_app;
  end if;
end;
$$;
