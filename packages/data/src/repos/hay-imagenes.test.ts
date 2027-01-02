import { DummyDriver, Kysely, PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler } from 'kysely';
import { afterEach, expect, it, vi } from 'vitest';

import type { Esquema } from '../esquema.ts';
import { hayImagenes } from './hay-imagenes.ts';

/** Una base que contesta lo que se le diga, y cuenta cuántas veces se le preguntó. */
function baseQueContesta() {
  const base = { esta: false, veces: 0 };
  class Driver extends DummyDriver {
    override acquireConnection() {
      return Promise.resolve({
        executeQuery: <R>() => ((base.veces += 1), Promise.resolve({ rows: [{ esta: base.esta }] as R[] })),
        async *streamQuery() {},
      });
    }
  }
  const db = new Kysely<Esquema>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new Driver(),
      createIntrospector: (suya) => new PostgresIntrospector(suya),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { base, db };
}
afterEach(() => vi.restoreAllMocks());

it('sin la migración contesta que no y no pregunta a cada rato; al aplicarla se entera solo, y ya no vuelve a preguntar', async () => {
  const { base, db } = baseQueContesta();
  let ahora = 1_000_000;
  vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  expect([await hayImagenes(db), await hayImagenes(db), base.veces]).toEqual([false, false, 1]);
  base.esta = true;
  expect(await hayImagenes(db)).toBe(false);
  ahora += 61_000;
  expect([await hayImagenes(db), base.veces]).toEqual([true, 2]);
  ahora += 3_600_000;
  expect([await hayImagenes(db), base.veces]).toEqual([true, 2]);
});
