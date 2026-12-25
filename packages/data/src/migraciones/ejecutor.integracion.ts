import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { configuracionDe } from '../cliente.ts';
import { migrar } from './ejecutor.ts';

/** `scripts/motor-pruebas.mjs` ya aplicó todo en esta base nueva antes de correr esto. Migra el dueño, no la app. */
const cliente = new pg.Client(configuracionDe(process.env['MOTOR_PRUEBAS_DUENO'] ?? ''));
beforeAll(() => cliente.connect());
afterAll(() => cliente.end());

it('aplicarlas otra vez no hace nada, y las dos omitidas quedan anotadas', async () => {
  const hecho = await migrar(cliente, {});
  expect(hecho).toMatchObject({ aplicadas: [], anotadas: [] });
  const { rows } = await cliente.query<{ nombre: string }>(
    'select nombre from _migraciones where version in (42, 43) order by version',
  );
  expect(rows).toHaveLength(2);
  expect(rows.every((fila) => fila.nombre.includes('conocida, no aplicada'))).toBe(true);
});

it('las tablas de registro tampoco se pueden leer desde fuera', async () => {
  const { rows } = await cliente.query<{ relname: string }>(
    `select relname from pg_class
      where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`,
  );
  expect(rows).toEqual([]);
});

it('el rastro del dinero se escribe una vez: la app no lo cambia ni lo borra', async ({ skip }) => {
  const { rowCount } = await cliente.query("select 1 from pg_roles where rolname = 'morphiqpos_app'");
  skip(rowCount === 0, 'este Postgres no tiene el rol de la app');
  const { rows } = await cliente.query<{ tabla: string; puede: string[] }>(
    `select tabla, array_agg(que order by que) filter (
              where has_table_privilege('morphiqpos_app', 'public.' || tabla, que)) as puede
       from unnest(array['conteos_de_insumo', 'cortes_corregidos', 'operaciones', 'pagos_de_papeles',
                         'precios_cambiados', 'propinas_entregadas']) tabla,
            unnest(array['select', 'insert', 'update', 'delete', 'truncate']) que
      group by tabla order by tabla`,
  );
  expect(rows).toHaveLength(6);
  expect(rows.filter((una) => una.puede.join() !== 'insert,select')).toEqual([]);
  // Una medida que ya no se vende se apaga: hay cuentas que la nombran.
  const { rows: medidas } = await cliente.query<{ borra: boolean }>(
    `select has_table_privilege('morphiqpos_app', 'public.producto_medidas', 'delete, truncate') as borra`,
  );
  expect(medidas).toEqual([{ borra: false }]);
});
