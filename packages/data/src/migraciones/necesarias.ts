import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/**
 * Las migraciones sin las que este código no trabaja, cada una con una columna que ella puso. Se busca la
 * columna y no el registro de migraciones, porque ése la app no lo puede leer.
 */
export const NECESARIAS = [
  { version: 500, tabla: 'credenciales_pin', columna: 'huella' },
  { version: 501, tabla: 'pagos', columna: 'parte' },
  { version: 502, tabla: 'sesiones_caja', columna: 'dia_de_trabajo' },
  { version: 503, tabla: 'sesiones_caja', columna: 'nombre_de_caja' },
  { version: 504, tabla: 'zonas', columna: 'piso_id' },
  { version: 505, tabla: 'cajas', columna: 'fondo_fijo_centavos' },
  { version: 506, tabla: 'ordenes', columna: 'iva_bp' },
  { version: 507, tabla: 'ordenes', columna: 'prometida_para' },
  { version: 508, tabla: 'pagos', columna: 'empleado_cobra_id' },
  { version: 509, tabla: 'pagos', columna: 'empleado_atiende_id' },
  { version: 510, tabla: 'sesiones_caja', columna: 'primer_conteo_centavos' },
  { version: 511, tabla: 'sesiones_caja', columna: 'del_equipo_centavos' },
  { version: 512, tabla: 'ordenes', columna: 'descuento_tope_bp' },
] as const;

/** Los números de las que esta base no tiene, en orden. */
export async function migracionesQueFaltan(tx: Transaccion): Promise<readonly number[]> {
  const { rows } = await sql<{ version: number }>`
    select n.version
      from json_to_recordset(${JSON.stringify(NECESARIAS)}::json) n (version int, tabla text, columna text)
     where not exists (
       select 1 from pg_catalog.pg_attribute a
        where a.attrelid = to_regclass('public.' || n.tabla) and a.attname = n.columna
          and not a.attisdropped)
     order by n.version
  `.execute(tx);
  return rows.map(({ version }) => version);
}
