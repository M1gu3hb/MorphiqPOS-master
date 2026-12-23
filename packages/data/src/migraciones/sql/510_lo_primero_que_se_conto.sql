-- 510 · Lo primero que se contó en una caja.
--
-- Quien lleva la caja la cuenta sin ver lo que debe haber. Al decir cuánto contó ya se le enseña, y puede contar
-- otra vez; lo primero que dijo se queda aquí y sale en el papel del corte.
-- Vacío: nadie ha contado, la contó quien sí lo veía, o es de antes. El motor viejo no lee estas columnas.
-- No se borra ni se cambia ningún dato.

alter table public.sesiones_caja
  add column primer_conteo_centavos bigint check (primer_conteo_centavos >= 0),
  -- Lo que debía haber en ese momento: después puede haberse vendido más.
  add column primer_conteo_esperado_centavos bigint,
  add column primer_conteo_en timestamptz,
  add constraint sesiones_caja_primer_conteo_completo check (
    num_nonnulls(primer_conteo_centavos, primer_conteo_esperado_centavos, primer_conteo_en) in (0, 3));

comment on column public.sesiones_caja.primer_conteo_centavos is
  'Lo primero que contó quien la lleva, sin ver lo que debía haber.';
