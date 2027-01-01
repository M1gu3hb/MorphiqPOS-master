import { sql } from 'kysely';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { cerrarDb, conTransaccion } from '../cliente.ts';
import { migracionesQueFaltan } from './necesarias.ts';

// Quitar columnas sólo lo puede el dueño.
beforeAll(() => vi.stubEnv('DATABASE_URL', process.env['MOTOR_PRUEBAS_DUENO']));
afterAll(async () => {
  vi.unstubAllEnvs();
  await cerrarDb();
});

/** Con lo que Postgres dice que no alcanzó a apartar una tabla. */
const OCUPADA = '55P03';

/** Lo que faltaría sin esas columnas. Se deshace siempre. */
async function sin(columnas: readonly (readonly [tabla: string, columna: string])[]) {
  let faltan: readonly number[] = [];
  const deshacer = new Error('se deshace');
  const intentar = () =>
    conTransaccion(async (tx) => {
      await sql`set local lock_timeout = '200ms'`.execute(tx);
      for (const [tabla, columna] of columnas) {
        await sql`alter table ${sql.table(tabla)} drop column ${sql.ref(columna)}`.execute(tx);
      }
      faltan = await migracionesQueFaltan(tx);
      throw deshacer;
    }).catch((error: unknown) => error);
  // Las demás pruebas usan estas tablas al mismo tiempo. Si una está ocupada, se sueltan todas y se vuelve a empezar:
  // esperarla con las otras apartadas tumbaría a la otra prueba.
  for (let vez = 0; vez < 100; vez += 1) {
    const error = await intentar();
    if (error === deshacer) return faltan;
    if ((error as { code?: string }).code !== OCUPADA) throw error;
  }
  throw new Error('Las tablas nunca se desocuparon.');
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
      ['orden_lineas', 'portal_renglon_id'],
      ['mesas', 'qr_anterior'],
      ['ordenes', 'descuento_quitado'],
      ['productos', 'estacion_preparacion_id'],
      ['comanda_items', 'cancelacion_vista_en'],
      ['movimientos_stock', 'operacion_id'],
      ['productos', 'receta_rinde'],
      ['pagos_de_papeles', 'movimiento_caja_id'],
      ['modificador_opciones', 'agotada_hasta'],
      ['devoluciones', 'de_pago_id'],
      ['sesiones', 'terminal_id'],
      ['respaldos', 'regresado_en'],
      ['fidelidad_lecturas', 'canje_id'],
      ['fidelidad_tarjetas', 'aviso'],
      ['reservas_ocupa', 'cuarto'],
      ['reservas_avisos_pago', 'aplicado_en'],
      ['reservas_anticipos', 'usado_centavos'],
      ['orden_lineas', 'gasto'],
      ['fidelidad_programas', 'guarda_desde'],
      ['orden_lineas', 'medida_id'],
      ['portal_lugares', 'salio_en'],
      ['devoluciones', 'corte_id'],
      ['sesiones_caja', 'billetes'],
      ['secciones_cerradas', 'zona_id'],
      ['mapas_de_siempre', 'mapa'],
      ['cambios_de_billetes', 'billetes'],
      ['productos', 'visible_para_llevar'],
      ['fidelidad_movimientos', 'vino_de'],
    ]),
  ).toEqual([505, 506, 507, 508, 509, 510, 511, 512, 513, 514, 515, 516, 517, 520, 521, 522, 523, 530, 531, 532, 533, 534, 535, 536, 551, 552, 553, 554, 555, 556, 557, 558, 559, 560, 561, 565]);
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
  // Sin permiso para las sesiones no entra nadie: que se diga al arrancar.
  const deshacer = new Error('se deshace');
  const sinPermiso = conTransaccion(async (tx) => {
    await sql`revoke delete on sesiones from morphiqpos_app`.execute(tx);
    await sql`set local role morphiqpos_app`.execute(tx);
    expect(await migracionesQueFaltan(tx)).toEqual([519]);
    throw deshacer;
  });
  await expect(sinPermiso).rejects.toBe(deshacer);
});
