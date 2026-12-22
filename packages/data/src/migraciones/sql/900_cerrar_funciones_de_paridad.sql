-- ─────────────────────────────────────────────────────────────────────────────
-- 900 · CERRAR A PUBLIC DOS FUNCIONES QUE LA PARIDAD TRAJO ABIERTAS (H-060, decisión A-66).
--
-- MIGRACIÓN PROPIA DEL MAESTRO. No existe en el cliente de origen y no se trae de él: las del maestro se
-- numeran DESDE EL 900; el cliente de origen sigue numerando desde el 205, y un mismo número con otro
-- contenido sería peor que un hueco (A-61). El ejecutor aplica «lo que está en disco y no en el registro»,
-- así que acepta el hueco entre la 204 y la 900.
--
-- ── Qué corrige ──────────────────────────────────────────────────────────────────────────────────────────
-- PostgreSQL concede EXECUTE a PUBLIC a toda función nueva, y `anon` y `authenticated` lo heredan de PUBLIC.
-- Las migraciones 055 y 165 lo retiran con `revoke execute on all functions in schema public from public`, pero
-- ese `revoke` sólo alcanza a las funciones que ya existen cuando corre, y `alter default privileges … in schema
-- public` no quita el EXECUTE de fábrica de PUBLIC. Dos funciones nacieron después y nadie las cerró:
--   · costo_exacto_coherente()                     · la crea la 195 (trigger de los costos exactos del insumo)
--   · productos_orden_al_cambiar_de_categoria()    · la crea la 196 (trigger del orden dentro de la categoría)
-- Las dos son de trigger: no se llaman a mano. Una función de trigger no necesita EXECUTE para dispararse (el
-- privilegio se comprueba al crear el disparador, no al ejecutarlo), así que cerrarlas no cambia ningún
-- comportamiento. `verify:rls` las marcaba en producción: «anon conserva EXECUTE», «authenticated conserva EXECUTE».
--
-- ── Por qué es una migración nueva y no un cambio a la 195 y la 196 ───────────────────────────────────────
-- Están fijadas por hash (`paridad-2.contrato.test.ts`) y ya aplicadas en producción: son las del cliente de
-- origen, byte por byte.
--
-- ── Cómo ─────────────────────────────────────────────────────────────────────────────────────────────────
-- Aditiva (sólo quita un privilegio) e idempotente (revocar lo que ya no está concedido no falla; puede correr
-- dos veces). `anon` y `authenticated` existen en Supabase y NO en un Postgres pelado (la CI, las bases locales):
-- se revoca a ellos sólo si existen, con el mismo patrón de la 055, la 165 y la 179. El rol privado de la
-- aplicación y `service_role` no se tocan.
-- ─────────────────────────────────────────────────────────────────────────────

do $$
begin
  if to_regprocedure('public.costo_exacto_coherente()') is null then
    raise exception '900: no existe public.costo_exacto_coherente() (la crea la 195)';
  end if;
  if to_regprocedure('public.productos_orden_al_cambiar_de_categoria()') is null then
    raise exception '900: no existe public.productos_orden_al_cambiar_de_categoria() (la crea la 196)';
  end if;
end $$;

revoke execute on function public.costo_exacto_coherente() from public;
revoke execute on function public.productos_orden_al_cambiar_de_categoria() from public;

do $$
declare
  roles_publicos text;
begin
  select string_agg(quote_ident(rolname), ', ' order by rolname)
    into roles_publicos
    from pg_catalog.pg_roles
   where rolname in ('anon', 'authenticated');

  if roles_publicos is null then
    raise notice 'Roles anon/authenticated ausentes: no es Supabase.';
    return;
  end if;

  execute format('revoke execute on function public.costo_exacto_coherente() from %s', roles_publicos);
  execute format(
    'revoke execute on function public.productos_orden_al_cambiar_de_categoria() from %s',
    roles_publicos
  );
end $$;

-- ── Lo que tiene que haber quedado ───────────────────────────────────────────────────────────────────────
do $$
declare
  funcion text;
begin
  foreach funcion in array array[
    'public.costo_exacto_coherente()',
    'public.productos_orden_al_cambiar_de_categoria()'
  ]
  loop
    if exists (
      select 1
        from pg_catalog.pg_proc p
       where p.oid = funcion::regprocedure
         and (
           p.proacl is null
           or exists (
             select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'
           )
         )
    ) then
      raise exception '900: % conserva EXECUTE para PUBLIC', funcion;
    end if;

    -- `anon` y `authenticated` (si existen) tampoco pueden quedarse con EXECUTE: ni heredado ni concedido. Un
    -- `revoke` del dueño no quita lo que otro rol con GRANT OPTION les haya dado; eso se ve aquí y no se calla.
    if exists (
      select 1
        from pg_catalog.pg_roles r
       where r.rolname in ('anon', 'authenticated')
         and has_function_privilege(r.oid, funcion::regprocedure, 'EXECUTE')
    ) then
      raise exception '900: % conserva EXECUTE para anon o authenticated', funcion;
    end if;
  end loop;
end $$;
