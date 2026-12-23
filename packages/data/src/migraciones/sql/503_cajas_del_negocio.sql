-- 503 · Las cajas que el negocio agrega, nombra, pinta, ordena y quita.
--
-- Una caja sigue siendo un lugar de su sucursal, del 1 al 4 (179 y 193), y sus cortes la buscan por ese
-- lugar. Aquí va lo que se sabe de ella. Una sin renglón es como las de antes: está puesta si su lugar cabe
-- en `sucursales.cajas_simultaneas`, y se llama como diga `nombres_de_cajas`.
--
--   · activa            falso: se quitó. No se borra: puede volver con su nombre y sus cortes
--   · nombre_de_caja    cómo se llamaba la caja de un corte, sólo si su lugar ya es de otra. Vacío casi siempre:
--                       un lugar se vuelve a usar cuando los cuatro ya tuvieron caja
--
-- El motor viejo no lee esta tabla: para él valen el cupo y los nombres de siempre, que el nuevo mantiene al
-- día. No se borra ni se cambia ningún dato.

create table public.cajas (
  organizacion_id  uuid        not null,
  sucursal_id      uuid        not null,
  lugar            smallint    not null check (lugar between 1 and 4),
  nombre           text        check (length(btrim(nombre)) between 1 and 40),
  -- El nombre de un color de la pantalla, no el color.
  color            text        check (color ~ '^[a-z][a-z0-9-]{0,23}$'),
  -- Vacío: va en su lugar.
  orden            smallint,
  activa           boolean     not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (sucursal_id, lugar),
  constraint cajas_sucursal_misma_org foreign key (sucursal_id, organizacion_id)
    references public.sucursales (id, organizacion_id) on delete cascade
);

create trigger cajas_tocar_updated_at
  before update on public.cajas for each row execute function public.tocar_updated_at();

alter table public.sesiones_caja
  add column nombre_de_caja text;

comment on table public.cajas is
  'Lo que el negocio le puso a cada caja de una sucursal. Sin renglón, la caja es como las de antes.';
comment on column public.sesiones_caja.nombre_de_caja is
  'Cómo se llamaba su caja, si ese lugar ya es de otra. Vacío: la de su lugar.';

-- ── Seguridad por filas, como en las demás tablas ───────────────────────────

do $$
declare
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated');

  alter table public.cajas enable row level security;
  alter table public.cajas force row level security;
  if roles_publicos is not null then
    execute format('revoke all privileges on table public.cajas from %s', roles_publicos);
  end if;
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'morphiqpos_app') then
    grant select, insert, update, delete on table public.cajas to morphiqpos_app;
  end if;
end;
$$;
