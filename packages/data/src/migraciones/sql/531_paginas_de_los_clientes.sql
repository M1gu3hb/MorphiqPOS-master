-- 531 · Lo que comparten las páginas de los clientes: su dirección y el teléfono comprobado. Y cómo se ve la tarjeta.
--
--   · enlaces_publicos    la dirección de cada sucursal. Ninguna se vuelve a dar a otro negocio
--   · telefono_codigos    los códigos que se mandan para comprobar un teléfono. Sólo su huella
--   · telefono_aparatos   qué teléfono comprobó cada aparato, en ese negocio y nada más
--   · fidelidad_caras     el diseño de la tarjeta del negocio
--
-- Sólo agrega. Ninguna ruta pública usa esto todavía.

create table public.enlaces_publicos (
  enlace          text        primary key check (enlace ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(enlace) between 4 and 40),
  organizacion_id uuid        not null,
  sucursal_id     uuid        not null,
  empleado_id     uuid        not null,
  -- El que manda es el último que escogió. Los de antes siguen siendo suyos y llevan al mismo lugar.
  elegido_en      timestamptz not null default now(),
  foreign key (sucursal_id, organizacion_id) references public.sucursales (id, organizacion_id) on delete restrict,
  foreign key (empleado_id, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict
);
create index enlaces_publicos_por_sucursal on public.enlaces_publicos (organizacion_id, sucursal_id, elegido_en desc);

create table public.telefono_codigos (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null references public.organizaciones (id) on delete cascade,
  telefono_huella text        not null check (length(telefono_huella) = 64),
  -- Completo sólo mientras hace falta: se quita al usarse, al morir o al vencer.
  telefono        text        check (telefono ~ '^[2-9][0-9]{9}$'),
  codigo_huella   text        not null check (length(codigo_huella) = 64),
  intentos        smallint    not null default 0 check (intentos between 0 and 5),
  -- Repetida la petición, es el mismo envío.
  intento_huella  text        not null check (length(intento_huella) = 64),
  termina         text        not null check (termina ~ '^[0-9]{2}$'),
  vence_en        timestamptz not null,
  usado_en        timestamptz,
  muerto_en       timestamptz,
  created_at      timestamptz not null default now(),
  unique (organizacion_id, intento_huella),
  check (telefono is null or (usado_en is null and muerto_en is null))
);
create index telefono_codigos_vivos on public.telefono_codigos (organizacion_id, telefono_huella)
  where usado_en is null and muerto_en is null;
create index telefono_codigos_por_borrar on public.telefono_codigos (vence_en) where telefono is not null;

create table public.telefono_aparatos (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null references public.organizaciones (id) on delete cascade,
  llave_huella    text        not null unique check (length(llave_huella) = 64),
  telefono        text        check (telefono ~ '^[2-9][0-9]{9}$'),
  vence_en        timestamptz not null,
  olvidado_en     timestamptz,
  created_at      timestamptz not null default now(),
  check (olvidado_en is null or telefono is null)
);
create index telefono_aparatos_por_borrar on public.telefono_aparatos (vence_en) where telefono is not null;

create table public.fidelidad_caras (
  organizacion_id uuid        primary key references public.organizaciones (id) on delete cascade,
  cara            jsonb       not null check (jsonb_typeof(cara) = 'object'),
  version         integer     not null default 1 check (version >= 1),
  empleado_id     uuid        not null,
  updated_at      timestamptz not null default now(),
  foreign key (empleado_id, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict
);
-- Qué aviso de privacidad vio al darse de alta.
alter table public.fidelidad_tarjetas
  add column aviso text check (length(aviso) between 1 and 40);

do $$
declare
  tabla text;
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ') into roles_publicos
    from pg_roles where rolname in ('anon', 'authenticated');
  foreach tabla in array array['enlaces_publicos', 'telefono_codigos', 'telefono_aparatos',
                               'fidelidad_caras'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'morphiqpos_app') then
    -- Sin borrar: así ningún enlace queda libre para otro.
    grant select, insert, update on table public.enlaces_publicos, public.telefono_codigos,
      public.telefono_aparatos, public.fidelidad_caras to morphiqpos_app;
  end if;
end;
$$;
