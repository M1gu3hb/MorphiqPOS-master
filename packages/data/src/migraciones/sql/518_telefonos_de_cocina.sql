-- 518 · El teléfono que hace de pantalla de una estación de cocina.
--
-- Se conecta con un código de un solo uso que vence en minutos y a cambio recibe su propia llave. De los dos sólo se guarda
-- la huella. Ve y mueve esa estación en esa sucursal, nada más, y sólo ese día de trabajo. El motor viejo firmaba un código
-- distinto cada día sin guardar nada: no lee esta tabla. No se cambia ningún dato.

create table public.telefonos_de_cocina (
  id                   uuid        primary key default gen_random_uuid(),
  organizacion_id      uuid        not null,
  sucursal_id          uuid        not null,
  estacion_id          uuid        not null,
  codigo_huella        text        not null unique,
  codigo_vence_en      timestamptz not null,
  -- Desde aquí, sólo si ya se conectó.
  llave_huella         text        unique,
  aparato              text        check (length(aparato) between 1 and 40),
  conectado_en         timestamptz,
  dia                  date,
  visto_en             timestamptz,
  desconectado_en      timestamptz,
  empleado_conecto_id  uuid,
  created_at           timestamptz not null default now(),
  constraint telefonos_de_cocina_conectado_completo check (
    num_nonnulls(llave_huella, aparato, conectado_en, dia, visto_en) in (0, 5)),
  constraint telefonos_de_cocina_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint telefonos_de_cocina_estacion_misma_org foreign key (estacion_id, organizacion_id)
    references public.estaciones_preparacion (id, organizacion_id) on delete cascade,
  constraint telefonos_de_cocina_conecto_misma_org foreign key (empleado_conecto_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete set null (empleado_conecto_id)
);

create index telefonos_de_cocina_por_estacion
  on public.telefonos_de_cocina (organizacion_id, sucursal_id, estacion_id);

-- Para que un toque repetido no cuente dos veces.
create table public.telefonos_de_cocina_intentos (
  telefono_id uuid        not null references public.telefonos_de_cocina (id) on delete cascade,
  intento     text        not null check (length(intento) between 1 and 64),
  created_at  timestamptz not null default now(),
  primary key (telefono_id, intento)
);

comment on table public.telefonos_de_cocina is 'Los teléfonos que hacen de pantalla de una estación.';
comment on column public.telefonos_de_cocina.dia is 'El día de trabajo en que se conectó: con otro ya no sirve.';

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────

do $$
declare
  tabla text;
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated');

  foreach tabla in array array['telefonos_de_cocina', 'telefonos_de_cocina_intentos'] loop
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
