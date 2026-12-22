import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { configuracionDe } from '../cliente.ts';
import { migrar } from './ejecutor.ts';

/** `scripts/motor-pruebas.mjs` ya aplicó todo en esta base nueva antes de correr esto. */
const cliente = new pg.Client(configuracionDe(process.env['DATABASE_URL'] ?? ''));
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
