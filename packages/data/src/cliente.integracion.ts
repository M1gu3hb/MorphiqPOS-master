import { sql } from 'kysely';
import { afterAll, expect, it } from 'vitest';

import { cerrarDb, conTransaccion, configuracionDe, obtenerDb } from './cliente.ts';

afterAll(cerrarDb);

const cual = async (): Promise<number> => {
  const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(obtenerDb());
  return rows[0]?.pid ?? 0;
};
const duerme = (ms: number) => new Promise((listo) => setTimeout(listo, ms));
const espera = configuracionDe('postgresql://postgres@127.0.0.1/x').idleTimeoutMillis ?? 0;

it('lo que se pide seguido usa la misma conexión, aunque pase un momento entre una cosa y otra', async () => {
  const primera = await cual();
  expect(await cual()).toBe(primera);
  expect(await conTransaccion(async (tx) => (await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(tx)).rows[0]?.pid)).toBe(primera);
  await duerme(espera / 2);
  expect(await cual()).toBe(primera);
});

it('sin uso se cierra pronto, y la siguiente consulta abre otra sin que nadie lo note', async () => {
  const antes = await cual();
  await duerme(espera + 300);
  const { rows } = await sql<{ siguen: number }>`select count(*)::int as siguen from pg_stat_activity where pid = ${antes}`.execute(obtenerDb());
  expect(rows[0]?.siguen).toBe(0);
  expect(await cual()).not.toBe(antes);
});
