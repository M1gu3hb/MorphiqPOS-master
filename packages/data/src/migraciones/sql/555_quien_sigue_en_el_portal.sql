-- 555 · El portal del comensal: quién sigue en la mesa y cuánto se guarda de cada quien.
--
--   · portal_lugares.salio_en   el mesero sacó los teléfonos, o cambió el código. Lo que ya pidió se queda en la cuenta
--   · portal_lugares.gestos     cuántas cosas ha hecho en esta visita: tiene un tope
--   · portal_intentos.huella    qué se hizo con esa clave: con otra cosa ya no sirve
--
-- Sólo agrega.

alter table public.portal_lugares
  add column salio_en timestamptz,
  add column gestos integer not null default 0 check (gestos >= 0);

alter table public.portal_intentos
  add column huella text check (length(huella) = 64);

-- Para olvidar a tiempo lo de quien ya se fue.
create index portal_lugares_con_alergia on public.portal_lugares (organizacion_id) where alergia is not null;
create index portal_lugares_por_olvidar on public.portal_lugares (organizacion_id, created_at)
  where nombre is not null or comentario is not null;
create index portal_renglones_por_olvidar on public.portal_renglones (organizacion_id, created_at)
  where nota is not null;

comment on column public.portal_lugares.salio_en is
  'Cuándo lo sacó el restaurante. Para volver a la mesa lee otra vez el código, y es un lugar nuevo.';
comment on column public.portal_lugares.alergia is 'Sólo mientras dura la visita: al cerrarse se borra.';
