import { sql, type Kysely } from 'kysely';
import pg from 'pg';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { cerrarDb, conTransaccion, obtenerDb } from './cliente.ts';
import type { Esquema } from './esquema.ts';
import { esFalloDeConexion } from './reintento-de-conexion.ts';

afterEach(() => void vi.restoreAllMocks());
afterAll(cerrarDb);

const CALLADA = sql.lit('idle_in_transaction_session_timeout');
/** Qué conexión es y cuánto aguanta callada a media transacción. */
const como = async (db: Kysely<Esquema>) => {
  const { rows } = await sql<{ pid: number; aguanta: string }>`
    select pg_backend_pid() as pid, current_setting(${CALLADA}) as aguanta
  `.execute(db);
  return rows[0];
};

describe('el límite de una transacción callada', () => {
  it('lo lleva toda transacción, se abra como se abra', async () => {
    const abierta = await obtenerDb().startTransaction().execute();
    const aguantan = [
      await conTransaccion(como),
      await obtenerDb().transaction().execute(como),
      await obtenerDb().transaction().setIsolationLevel('serializable').setAccessMode('read only').execute(como),
      await como(abierta),
    ];
    await abierta.commit().execute();
    expect(aguantan.map((una) => una?.aguanta)).toEqual(['20s', '20s', '20s', '20s']);
  });

  it('se abre como se pidió', async () => {
    const modo = (db: Kysely<Esquema>) =>
      sql<object>`select current_setting('transaction_isolation') as nivel, current_setting('transaction_read_only') as lee`.execute(db);
    expect((await conTransaccion(modo)).rows).toEqual([{ nivel: 'read committed', lee: 'off' }]);
    const otra = obtenerDb().transaction().setIsolationLevel('serializable').setAccessMode('read only');
    expect((await otra.execute(modo)).rows).toEqual([{ nivel: 'serializable', lee: 'on' }]);
  });

  it('se acaba con ella, quede o no quede: la conexión sigue como estaba', async () => {
    const antes = await como(obtenerDb());
    expect(antes?.aguanta).toBe('0');
    expect(await conTransaccion(como)).toEqual({ pid: antes?.pid, aguanta: '20s' });
    expect(await como(obtenerDb())).toEqual(antes);
    const falla = conTransaccion(async (tx) => {
      await como(tx);
      throw new Error('no quedó');
    });
    await expect(falla).rejects.toThrow('no quedó');
    expect(await como(obtenerDb())).toEqual(antes);
  });

  it('no cuesta otro viaje', async () => {
    await como(obtenerDb());
    const consulta = vi.spyOn(pg.Client.prototype, 'query');
    await conTransaccion(como);
    expect(consulta).toHaveBeenCalledTimes(3);
  });

  it('si no se pudo poner, falla, y la conexión no regresa con la transacción abierta', async () => {
    const antes = await como(obtenerDb());
    const deVerdad = pg.Client.prototype.query as (...lo: unknown[]) => unknown;
    vi.spyOn(pg.Client.prototype, 'query').mockImplementationOnce(function (this: pg.Client, texto: unknown, ...mas: unknown[]) {
      return deVerdad.call(this, String(texto).replace("'20s'", "'nada'"), ...mas) as never;
    });
    await expect(conTransaccion(como)).rejects.toThrow('invalid value');
    expect(await como(obtenerDb())).toEqual(antes);
    expect(await conTransaccion(como)).toEqual({ pid: antes?.pid, aguanta: '20s' });
  });
});

it('la base suelta lo que se quedó a medias, y a quien despierta tarde le falla como corte', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  let tomado = () => {};
  const yaLoTomo = new Promise<void>((listo) => void (tomado = listo));
  let despertar = () => {};
  const despierta = new Promise<void>((listo) => void (despertar = listo));
  const candado = sql`select pg_advisory_xact_lock(hashtext('a medias'))`;
  const callada = conTransaccion(async (tx) => {
    await candado.execute(tx);
    // El mismo límite, veinte veces más corto, para no esperarlo entero.
    await sql`select set_config(${CALLADA}, (extract(epoch from current_setting(${CALLADA})::interval) * 50)::int::text, true)`.execute(tx);
    tomado();
    await despierta;
    await como(tx);
  }).then(
    () => 'no falló',
    (error: unknown) => esFalloDeConexion(error),
  );
  await yaLoTomo;
  await conTransaccion(async (tx) => {
    await sql`set local lock_timeout = '5s'`.execute(tx);
    await candado.execute(tx);
  });
  despertar();
  expect(await callada).toBe(true);
});
