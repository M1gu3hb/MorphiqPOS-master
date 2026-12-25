-- 553 · Qué es cada aparato, qué tiene conectado y con quién está abierto.
--
-- Sólo agrega. `terminales` ya guardaba su nombre, su llave y cuándo se le vio. Lo que tiene conectado lo cuenta él mismo:
-- nadie más lo sabe. El motor viejo no lee nada de esto; para él sigue siendo la misma tabla.

alter table public.terminales
  add column tipo text check (tipo in ('telefono', 'tableta', 'terminal', 'computadora')),
  add column sistema text check (length(sistema) between 1 and 80),
  add column conectado jsonb check (jsonb_typeof(conectado) = 'object'),
  add column sin_mandar integer not null default 0 check (sin_mandar >= 0),
  add column lugar_de_caja smallint check (lugar_de_caja between 1 and 4),
  add column prueba_de text check (prueba_de in ('impresora', 'cajon')),
  add column prueba_pedida_en timestamptz,
  add column version integer not null default 1,
  add constraint terminales_prueba_completa check ((prueba_de is null) = (prueba_pedida_en is null));

-- Una caja le toca a un aparato, no a dos.
create unique index terminales_una_por_caja on public.terminales (sucursal_id, lugar_de_caja) where lugar_de_caja is not null;

-- Con qué aparato se abrió cada sesión. Hasta hoy sólo lo sabía la cookie, y no se podía cerrar desde otro lado.
alter table public.sesiones add column terminal_id uuid references public.terminales (id) on delete set null;
create index sesiones_abiertas_por_terminal on public.sesiones (terminal_id) where terminal_id is not null and revocada_en is null;

comment on column public.terminales.conectado is 'Su impresora, si abre cajón y la última prueba, contado por el propio aparato.';
comment on column public.terminales.lugar_de_caja is 'La caja que le toca: el lugar de `cajas`. La que tiene abierta está en `sesiones_caja`.';
