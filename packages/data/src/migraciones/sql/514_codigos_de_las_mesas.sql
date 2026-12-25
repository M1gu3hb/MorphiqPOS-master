-- 514 · Los códigos de las mesas: cada una con su llave, y qué se ha impreso.
--
--   · mesas.qr_token        toda mesa nueva nace con la suya: 14 letras al azar. Las que ya tenían una la conservan
--   · mesas.qr_anterior     la de antes, para deshacer un cambio. `qr_cambiada_en`: cuándo se cambió
--   · codigos_tandas        cada vez que se imprimió: quién, cuándo y con qué diseño. `anulada_en`: al final no salieron
--   · codigos_impresos      qué llave y qué nombre llevaba cada papel
--
-- El motor viejo sigue leyendo `qr_token` igual. No se borra ni se cambia ninguna llave que ya exista.

-- Sin letras que se confundan al leerlas (i, l, o, 0, 1). Salen de dos uuid al azar, sin los bytes que no lo son.
create function public.llave_de_mesa() returns text
  language sql volatile
  set search_path = ''
as $$
  select string_agg(
           substr('abcdefghjkmnpqrstvwxyz23456789', 1 + get_byte(azar.bytes, lugar) % 30, 1), '' order by lugar)
    from (select uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) as bytes) azar,
         unnest(array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14, 15, 16]) lugar
$$;

comment on function public.llave_de_mesa() is 'La llave de un código de mesa: 14 letras al azar.';

update public.mesas set qr_token = public.llave_de_mesa() where qr_token is null;

alter table public.mesas
  alter column qr_token set default public.llave_de_mesa(),
  add column qr_anterior text,
  add column qr_cambiada_en timestamptz;

create table public.codigos_tandas (
  id               uuid        primary key default gen_random_uuid(),
  organizacion_id  uuid        not null,
  sucursal_id      uuid        not null,
  empleado_id      uuid,
  diseno           jsonb       not null check (jsonb_typeof(diseno) = 'object'),
  anulada_en       timestamptz,
  created_at       timestamptz not null default now(),
  constraint codigos_tandas_id_org_unica unique (id, organizacion_id),
  constraint codigos_tandas_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade,
  constraint codigos_tandas_empleado_misma_org foreign key (empleado_id, organizacion_id)
    references public.empleos (id, organizacion_id) on delete set null (empleado_id)
);

create index codigos_tandas_por_sucursal on public.codigos_tandas (sucursal_id, created_at desc);

create table public.codigos_impresos (
  tanda_id         uuid        not null,
  organizacion_id  uuid        not null,
  mesa_id          uuid        not null,
  llave            text        not null check (length(llave) between 1 and 64),
  nombre           text        not null check (length(nombre) between 1 and 60),
  primary key (tanda_id, mesa_id),
  constraint codigos_impresos_tanda_misma_org foreign key (tanda_id, organizacion_id)
    references public.codigos_tandas (id, organizacion_id) on delete cascade,
  constraint codigos_impresos_mesa_misma_org foreign key (mesa_id, organizacion_id)
    references public.mesas (id, organizacion_id) on delete cascade
);

create index codigos_impresos_por_mesa on public.codigos_impresos (mesa_id);

comment on column public.mesas.qr_anterior is 'La llave de antes del último cambio, por si se deshace.';
comment on table public.codigos_tandas is 'Cada vez que se imprimieron códigos de mesas.';
comment on table public.codigos_impresos is 'Qué llave y qué nombre llevaba cada código impreso.';

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────

revoke execute on function public.llave_de_mesa() from public;

do $$
declare
  tabla text;
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated');
  if roles_publicos is not null then
    execute format('revoke execute on function public.llave_de_mesa() from %s', roles_publicos);
  end if;

  foreach tabla in array array['codigos_tandas', 'codigos_impresos'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('alter table public.%I force row level security', tabla);
    if roles_publicos is not null then
      execute format('revoke all privileges on table public.%I from %s', tabla, roles_publicos);
    end if;
  end loop;

  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update, delete on table public.codigos_tandas, public.codigos_impresos to morphiqpos_app;
    -- Agregar una mesa le pone su llave.
    grant execute on function public.llave_de_mesa() to morphiqpos_app;
  end if;
end;
$$;
