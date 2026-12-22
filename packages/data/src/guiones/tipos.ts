/**
 * La consulta que escribe `esquema.ts` desde una base ya migrada. Si aparece un tipo de Postgres que no
 * está en la lista, el guion se detiene: un `any` disfrazado es peor que un fallo.
 */
export const CONSULTA_DE_TIPOS = `
with columnas as (
  select c.table_name as tabla, c.ordinal_position as pos, c.column_name as columna,
         c.is_nullable = 'YES' as nulo,
         c.column_default is not null or c.is_identity = 'YES' as generada,
         case c.udt_name
           when 'uuid' then 'string' when 'text' then 'string' when 'varchar' then 'string'
           when 'bpchar' then 'string' when 'inet' then 'string' when 'bool' then 'boolean'
           when 'int2' then 'number' when 'int4' then 'number' when 'int8' then 'bigint'
           when 'numeric' then 'string' when 'float4' then 'number' when 'float8' then 'number'
           when 'date' then 'string' when 'timestamptz' then 'Date' when 'timestamp' then 'Date'
           when 'time' then 'string' when 'daterange' then 'string'
           when 'tstzrange' then 'string' when 'tstzmultirange' then 'string'
           when '_text' then 'string[]' when '_int4' then 'number[]'
           when 'jsonb' then 'unknown' when 'json' then 'unknown'
           else '__SIN_MAPEAR_' || c.udt_name || '__'
         end as tipo
    from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name
   where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
     and c.table_name not in ('_migraciones', '_migraciones_nuevas')
),
lineas as (
  select tabla, pos,
         '  ' || columna || ': ' ||
         case
           when tipo = 'unknown' and generada then 'Generated<unknown>'
           when tipo = 'unknown' then 'unknown'
           when generada and nulo then 'Generated<' || tipo || ' | null>'
           when generada then 'Generated<' || tipo || '>'
           when nulo then tipo || ' | null'
           else tipo
         end || ';' as linea
    from columnas
),
interfaces as (
  select tabla,
         (select string_agg(initcap(p), '' order by n)
            from unnest(string_to_array(tabla, '_')) with ordinality u(p, n)) as nombre,
         string_agg(linea, chr(10) order by pos) as cuerpo
    from lineas group by tabla
)
select string_agg('export interface ' || nombre || ' {' || chr(10) || cuerpo || chr(10) || '}',
                  chr(10) || chr(10) order by tabla)
       || chr(10) || chr(10) || 'export interface Esquema {' || chr(10)
       || string_agg('  ' || tabla || ': ' || nombre || ';', chr(10) order by tabla)
       || chr(10) || '}' || chr(10) as fuente
  from interfaces
`;

const ENCABEZADO = `/**
 * Las tablas de la base. ARCHIVO GENERADO por \`node scripts/motor-tipos.mjs\`: no se edita a mano.
 *
 * \`Generated<T>\` marca las columnas con valor por omisión: opcionales al insertar, siempre presentes al
 * leer.
 */
import type { Generated } from 'kysely';

`;

export function armarEsquema(fuente: string | null | undefined): string {
  if (fuente === null || fuente === undefined) throw new Error('La base no tiene tablas.');
  const sinMapear = [...fuente.matchAll(/__SIN_MAPEAR_(\w+?)__/g)].map(([, tipo]) => tipo);
  if (sinMapear.length > 0) {
    throw new Error(`Tipos de Postgres sin equivalente: ${[...new Set(sinMapear)].join(', ')}.`);
  }
  return ENCABEZADO + fuente;
}
