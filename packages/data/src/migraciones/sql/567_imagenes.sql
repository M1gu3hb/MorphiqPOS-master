-- 567 · Las imágenes del negocio: el logo, la portada de su página y la foto de cada platillo.
--
--   · imagenes   dónde quedó cada una, para qué es y desde cuándo nadie la usa
--
-- Los archivos no van aquí: están en el almacén de imágenes. Aquí se apunta cuáles son, para que cada negocio use sólo las
-- suyas y para quitar las que ya nadie usa. El platillo y los ajustes guardan la dirección. Sólo agrega.

create table public.imagenes (
  id              uuid        primary key default gen_random_uuid(),
  organizacion_id uuid        not null references public.organizaciones (id) on delete cascade,
  uso             text        not null check (uso in ('platillo', 'logo', 'portada')),
  -- La que se ve y la que se guarda donde se usa. De ella salen las de sus otros tamaños.
  direccion       text        not null unique,
  -- Cómo se llaman en el almacén, con su carpeta.
  archivos        text[]      not null check (cardinality(archivos) > 0),
  bytes           int         not null check (bytes > 0),
  creada_en       timestamptz not null,
  -- Nula: se le apartó su lugar y todavía no llega.
  subida_en       timestamptz,
  -- Desde cuándo no la usa nadie. Nula: se usa, o todavía no se revisa.
  suelta_desde    timestamptz,
  -- Ya no se puede usar: falta quitar sus archivos.
  quitada_en      timestamptz
);
create index imagenes_del_negocio on public.imagenes (organizacion_id);
create index productos_con_imagen on public.productos (imagen_url) where imagen_url is not null;

comment on table public.imagenes is
  'Las imágenes que subió cada negocio. Los archivos están en el almacén de imágenes; aquí, cuáles son y si se usan.';

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────
do $$
declare
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated', 'service_role');
  alter table public.imagenes enable row level security;
  alter table public.imagenes force row level security;
  if roles_publicos is not null then
    execute format('revoke all privileges on table public.imagenes from %s', roles_publicos);
  end if;
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update, delete on table public.imagenes to morphiqpos_app;
  end if;
end;
$$;
