-- 513 · El portal del comensal: quién está sentado y qué va pidiendo desde su teléfono.
--
--   · portal_visitas     la gente de una cuenta. Sin cuenta todavía, la que espera en una mesa sin abrir
--   · portal_lugares     cada teléfono. De su llave sólo se guarda la huella
--   · portal_rondas      lo que la mesa pidió de una vez. Sin `en_cuenta_en`, espera a que le abran la mesa
--   · portal_renglones   lo que cada quien va juntando, con el precio que vio. Al pedirlo, con el de ese momento
--   · portal_intentos    para que un toque repetido no cuente dos veces
--   · orden_lineas.portal_renglon_id   de qué renglón del teléfono salió. Vacío: lo tomó el mesero
--
-- Lo pedido vive en la comanda de siempre: de aquí sólo se sabe quién lo pidió. El motor viejo no lee nada de esto
-- y sus carritos (`carritos_mesa`) no se tocan. No se borra ni se cambia ningún dato.

create table public.portal_visitas (
  id               uuid        primary key default gen_random_uuid(),
  organizacion_id  uuid        not null,
  sucursal_id      uuid        not null,
  mesa_id          uuid        not null,
  orden_id         uuid,
  llama_en         timestamptz,
  cuenta_en        timestamptz,
  propina_modo     text        check (propina_modo in ('pct', 'monto')),
  propina_valor    integer     check (propina_valor > 0),
  -- Cuándo fue alguien del equipo, y quién. Lo que se pida o se llame después vuelve a avisar.
  atendida_en      timestamptz,
  empleado_atendio_id uuid,
  -- Lo último que cambió del lado del restaurante, para decírselo a la mesa.
  dice_que         text        check (dice_que in ('vacio', 'cambio', 'acabo', 'sin-confirmar', 'mudada', 'juntas')),
  dice_platillos   jsonb       check (jsonb_typeof(dice_platillos) = 'array'),
  dice_en          timestamptz,
  cerrada_en       timestamptz,
  created_at       timestamptz not null default now(),
  constraint portal_visitas_id_org_unica unique (id, organizacion_id),
  constraint portal_visitas_propina_completa check (num_nonnulls(propina_modo, propina_valor) in (0, 2)),
  constraint portal_visitas_dice_completo check (num_nonnulls(dice_que, dice_en) in (0, 2)),
  constraint portal_visitas_atendio_misma_org foreign key (empleado_atendio_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete set null (empleado_atendio_id),
  constraint portal_visitas_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint portal_visitas_mesa_misma_org foreign key (mesa_id, organizacion_id)
    references public.mesas (id, organizacion_id) on delete cascade,
  constraint portal_visitas_orden_misma_org foreign key (orden_id, organizacion_id)
    references public.ordenes (id, organizacion_id) on delete cascade
);

-- Una por cuenta, y una sola esperando en cada mesa: dos teléfonos a la vez no hacen dos.
create unique index portal_visitas_una_por_cuenta on public.portal_visitas (orden_id)
  where orden_id is not null;
create unique index portal_visitas_una_esperando on public.portal_visitas (mesa_id)
  where orden_id is null and cerrada_en is null;

create table public.portal_lugares (
  id               uuid        primary key default gen_random_uuid(),
  organizacion_id  uuid        not null,
  visita_id        uuid        not null,
  llave_huella     text        not null unique,
  numero           smallint    not null check (numero > 0),
  silla            smallint    not null default -1 check (silla >= -1),
  nombre           text        check (length(nombre) between 1 and 40),
  alergia          text        check (length(alergia) between 1 and 60),
  calificacion     smallint    check (calificacion between 1 and 5),
  comentario       text        check (length(comentario) between 1 and 500),
  calificada_en    timestamptz,
  -- Cuándo tocó su teléfono: en una mesa sin abrir, de eso depende que siga ahí.
  toco_en          timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  constraint portal_lugares_id_org_unica unique (id, organizacion_id),
  constraint portal_lugares_numero_unico unique (visita_id, numero),
  constraint portal_lugares_calificacion_completa check (
    num_nonnulls(calificacion, calificada_en) in (0, 2)),
  constraint portal_lugares_visita_misma_org foreign key (visita_id, organizacion_id)
    references public.portal_visitas (id, organizacion_id) on delete cascade
);

create table public.portal_rondas (
  id               uuid        primary key default gen_random_uuid(),
  organizacion_id  uuid        not null,
  visita_id        uuid        not null,
  -- Quien tocó «Pedir». Vacío: ya no está, pero lo de los demás sigue.
  lugar_id         uuid,
  pidio_en         timestamptz not null default now(),
  en_cuenta_en     timestamptz,
  constraint portal_rondas_id_org_unica unique (id, organizacion_id),
  constraint portal_rondas_visita_misma_org foreign key (visita_id, organizacion_id)
    references public.portal_visitas (id, organizacion_id) on delete cascade,
  constraint portal_rondas_lugar_misma_org foreign key (lugar_id, organizacion_id)
    references public.portal_lugares (id, organizacion_id) on delete set null (lugar_id)
);

create index portal_rondas_por_visita on public.portal_rondas (visita_id);

create table public.portal_renglones (
  id               uuid        primary key default gen_random_uuid(),
  organizacion_id  uuid        not null,
  visita_id        uuid        not null,
  lugar_id         uuid        not null,
  ronda_id         uuid,
  producto_id      uuid        not null,
  cantidad         smallint    not null check (cantidad between 1 and 20),
  -- Lo elegido, con sus nombres y precios de ese momento, como en `orden_lineas.opciones`.
  opciones         jsonb       not null default '[]' check (jsonb_typeof(opciones) = 'array'),
  nota             text        check (length(nota) between 1 and 90),
  precio_centavos  bigint      not null check (precio_centavos >= 0),
  created_at       timestamptz not null default now(),
  constraint portal_renglones_id_org_unica unique (id, organizacion_id),
  constraint portal_renglones_visita_misma_org foreign key (visita_id, organizacion_id)
    references public.portal_visitas (id, organizacion_id) on delete cascade,
  constraint portal_renglones_lugar_misma_org foreign key (lugar_id, organizacion_id)
    references public.portal_lugares (id, organizacion_id) on delete cascade,
  constraint portal_renglones_ronda_misma_org foreign key (ronda_id, organizacion_id)
    references public.portal_rondas (id, organizacion_id) on delete cascade,
  constraint portal_renglones_producto_misma_org foreign key (producto_id, organizacion_id)
    references public.productos (id, organizacion_id) on delete cascade
);

create index portal_renglones_por_visita on public.portal_renglones (visita_id);
create index portal_renglones_por_lugar on public.portal_renglones (lugar_id);
create index portal_renglones_por_ronda on public.portal_renglones (ronda_id);

create table public.portal_intentos (
  lugar_id    uuid        not null references public.portal_lugares (id) on delete cascade,
  intento     text        not null check (length(intento) between 1 and 64),
  created_at  timestamptz not null default now(),
  primary key (lugar_id, intento)
);

alter table public.orden_lineas
  add column portal_renglon_id uuid references public.portal_renglones (id) on delete set null;

create index orden_lineas_del_portal on public.orden_lineas (portal_renglon_id)
  where portal_renglon_id is not null;

comment on table public.portal_visitas is 'La gente de una cuenta en el portal del comensal.';
comment on column public.portal_lugares.llave_huella is
  'Huella de la llave que trae la cookie del teléfono. La llave no se guarda.';
comment on column public.portal_rondas.en_cuenta_en is
  'Cuándo entró a la comanda. Vacío: la mesa no se ha abierto.';
comment on column public.orden_lineas.portal_renglon_id is
  'De qué renglón del portal salió. Vacío: lo tomó el mesero.';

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

  foreach tabla in array array['portal_visitas', 'portal_lugares', 'portal_rondas', 'portal_renglones',
                               'portal_intentos'] loop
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
