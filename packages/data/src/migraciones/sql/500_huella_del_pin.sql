-- 500 · Encontrar a la persona sólo con su PIN.
--
-- `huella` es un HMAC del negocio y el PIN con una llave que vive sólo en el servidor. Sirve para buscar
-- de quién es un PIN sin probarlo contra todos, y para que no se repita dentro de un negocio. Quien decide
-- si el PIN es bueno sigue siendo `pin_hash` (Argon2id).
--
-- El motor viejo escribe esta misma tabla y no conoce la huella. `huella_de` guarda de qué `pin_hash` es:
-- si el viejo cambia el PIN, ya no coinciden y la huella deja de valer. Por eso no hace falta ningún
-- disparador, y por eso el índice sólo mira las que valen.
--
-- Sólo agrega: dos columnas nulas y un índice. Los PIN que ya existen siguen igual en el motor viejo.

alter table public.credenciales_pin
  add column huella text,
  add column huella_de text,
  add constraint credenciales_pin_huella_forma check (huella ~ '^[0-9a-f]{64}$'),
  add constraint credenciales_pin_huella_completa check ((huella is null) = (huella_de is null));

create unique index credenciales_pin_huella_unica
  on public.credenciales_pin (huella)
  where huella_de = pin_hash;

comment on column public.credenciales_pin.huella is
  'HMAC del negocio y el PIN. Busca a la persona; no decide si el PIN es bueno.';
comment on column public.credenciales_pin.huella_de is
  'El pin_hash del que se calculó la huella. Si es otro, la huella ya no vale.';
