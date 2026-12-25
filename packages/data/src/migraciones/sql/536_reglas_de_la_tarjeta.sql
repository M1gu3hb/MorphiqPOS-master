-- 536 · Dos datos que le faltaban a la tarjeta de cliente frecuente.
--
--   · fidelidad_programas.guarda_desde  cuándo se bajaron los días que se guardan los datos: nadie se olvida antes de 30
--   · fidelidad_pases                   quién sacó el código de cada ticket
--
-- Sólo agrega.

alter table public.fidelidad_programas add column guarda_desde timestamptz;

create table public.fidelidad_pases (
  cuenta_id       uuid        not null,
  -- Una vez por persona: reimprimir el ticket no es otro.
  empleado_id     uuid        not null,
  organizacion_id uuid        not null,
  created_at      timestamptz not null default now(),
  primary key (cuenta_id, empleado_id),
  foreign key (cuenta_id, organizacion_id) references public.ordenes (id, organizacion_id) on delete restrict,
  foreign key (empleado_id, organizacion_id) references public.empleos (id, organizacion_id) on delete restrict
);

do $$
declare
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ') into roles_publicos
    from pg_roles where rolname in ('anon', 'authenticated');
  alter table public.fidelidad_pases enable row level security;
  alter table public.fidelidad_pases force row level security;
  if roles_publicos is not null then
    execute format('revoke all privileges on table public.fidelidad_pases from %s', roles_publicos);
  end if;
  if exists (select 1 from pg_roles where rolname = 'morphiqpos_app') then
    -- Sin cambiar ni borrar: lo que pasó se queda.
    grant select, insert on table public.fidelidad_pases to morphiqpos_app;
  end if;
end;
$$;
