import { sql } from 'kysely';
import { afterAll, expect, it } from 'vitest';

import { cerrarDb, conTransaccion } from '../cliente.ts';
import { migracionesQueFaltan } from './necesarias.ts';

afterAll(cerrarDb);

/** Lo que faltaría sin esas columnas. Se deshace siempre. */
async function sin(columnas: readonly (readonly [tabla: string, columna: string])[]) {
  let faltan: readonly number[] = [];
  const deshacer = new Error('se deshace');
  await conTransaccion(async (tx) => {
    for (const [tabla, columna] of columnas) {
      await sql`alter table ${sql.table(tabla)} drop column ${sql.ref(columna)}`.execute(tx);
    }
    faltan = await migracionesQueFaltan(tx);
    throw deshacer;
  }).catch((error: unknown) => {
    if (error !== deshacer) throw error;
  });
  return faltan;
}

it('con todas aplicadas no falta ninguna; sin alguna, dice cuáles', async () => {
  expect(await conTransaccion(migracionesQueFaltan)).toEqual([]);
  expect(await sin([['ordenes', 'prometida_para']])).toEqual([507]);
  expect(
    await sin([
      ['ordenes', 'prometida_para'],
      ['ordenes', 'iva_bp'],
      ['cajas', 'fondo_fijo_centavos'],
      ['pagos', 'empleado_cobra_id'],
      ['pagos', 'empleado_atiende_id'],
      ['sesiones_caja', 'primer_conteo_centavos'],
      ['sesiones_caja', 'del_equipo_centavos'],
      ['ordenes', 'descuento_tope_bp'],
    ]),
  ).toEqual([505, 506, 507, 508, 509, 510, 511, 512]);
});

it('el rol de la app también se entera, aunque no pueda leer el registro de migraciones', async ({ skip }) => {
  const { rows } = await conTransaccion((tx) =>
    sql`select 1 from pg_roles where rolname = 'morphiqpos_app'`.execute(tx),
  );
  skip(rows.length === 0, 'este Postgres no tiene el rol de la app');
  const faltan = await conTransaccion(async (tx) => {
    await sql`set local role morphiqpos_app`.execute(tx);
    return migracionesQueFaltan(tx);
  });
  expect(faltan).toEqual([]);
});
