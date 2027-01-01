import { connect, createServer, type AddressInfo } from 'node:net';

import { sql } from 'kysely';
import pg from 'pg';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { cerrarDb, configuracionDe, conTransaccion, obtenerDb, type Transaccion } from './cliente.ts';
import { esFalloDeConexion, leyendoConReintento } from './reintento-de-conexion.ts';

/** Lo que tumbaría el proceso: aquí nada más se apunta. */
const tumbaria: string[] = [];
const apuntar = (error: Error) => void tumbaria.push(error.message);
const registros = () => vi.mocked(console.error).mock.calls.map(([linea]) => String(linea));

beforeEach(() => {
  tumbaria.length = 0;
  process.on('uncaughtException', apuntar);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(async () => {
  process.off('uncaughtException', apuntar);
  vi.restoreAllMocks();
  await cerrarDb();
});

const duerme = (ms: number) => new Promise((listo) => setTimeout(listo, ms));
const cual = async (tx: Transaccion) => (await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(tx)).rows[0]?.pid ?? 0;
const cortar = (pid: number) => sql`select pg_terminate_backend(${pid})`.execute(obtenerDb());
const fallaPorElCorte = (va: Promise<unknown>) =>
  va.then(
    () => 'no falló',
    (error: unknown) => esFalloDeConexion(error),
  );

it('a media consulta falla sólo esa transacción: lo demás contesta, y la cortada no se vuelve a prestar', async () => {
  let cortada = 0;
  const una = conTransaccion(async (tx) => {
    cortada = await cual(tx);
    await sql`select pg_sleep(5)`.execute(tx);
  });
  const otra = conTransaccion(async (tx) => {
    await duerme(100);
    await cortar(cortada);
    await sql`select pg_sleep(0.3)`.execute(tx);
    return cual(tx);
  });

  expect(await fallaPorElCorte(una)).toBe(true);
  expect(await otra).toBeGreaterThan(0);
  const siguientes = await Promise.all(Array.from({ length: 5 }, () => conTransaccion(cual)));
  expect(siguientes).not.toContain(cortada);
  expect(tumbaria).toEqual([]);
});

it('entre una consulta y otra, la que sigue dice que se cortó', async () => {
  const cortada = conTransaccion(async (tx) => {
    await cortar(await cual(tx));
    await duerme(100);
    await cual(tx);
  });
  expect(await fallaPorElCorte(cortada)).toBe(true);
  expect(tumbaria).toEqual([]);
});

it('una lectura cortada se repite y contesta', async () => {
  let veces = 0;
  const leido = leyendoConReintento(() =>
    conTransaccion(async (tx) => {
      veces += 1;
      if (veces === 1) await cortar(await cual(tx));
      return cual(tx);
    }),
  );
  expect(await leido).toBeGreaterThan(0);
  expect(veces).toBe(2);
  expect(tumbaria).toEqual([]);
});

it('un corte se anota una vez y sin datos, la esté usando alguien o no', async () => {
  const anotado = '{"nivel":"error","modulo":"postgres","mensaje":"Se cortó una conexión con la base."}';
  const enUso = conTransaccion(async (tx) => {
    await cortar(await cual(tx));
    await cual(tx);
  });
  expect(await fallaPorElCorte(enUso)).toBe(true);
  await duerme(100);
  expect(registros()).toEqual([anotado]);

  await cerrarDb();
  const desdeAfuera = new pg.Client(configuracionDe(process.env['DATABASE_URL'] ?? ''));
  await desdeAfuera.connect();
  const sinUsar = await conTransaccion(cual);
  await desdeAfuera.query('select pg_terminate_backend($1)', [sinUsar]);
  await desdeAfuera.end();
  await duerme(100);
  expect(registros()).toEqual([anotado, anotado]);
  expect(tumbaria).toEqual([]);
});

it('la misma conexión, usada muchas veces, tiene siempre un solo oyente', async () => {
  const consulta = vi.spyOn(pg.Client.prototype, 'query');
  const pids = new Set<number>();
  for (let vez = 0; vez < 20; vez += 1) {
    await conTransaccion(async (tx) => {
      pids.add(await cual(tx));
      const conexion = consulta.mock.contexts.at(-1) as unknown as pg.Client;
      expect(conexion.listenerCount('error')).toBe(1);
    });
  }
  expect(pids.size).toBe(1);
});

it('si el «quedó» no alcanza a llegar, falla como corte y no como un «no»: en la base sí quedó', async () => {
  const directa = process.env['DATABASE_URL'] ?? '';
  const destino = new URL(directa);
  // Un paso a la base que se corta justo después de que ella recibe el «commit».
  const paso = createServer((aqui) => {
    const alla = connect(Number(destino.port || 5432), destino.hostname);
    aqui.on('error', () => undefined).on('data', (datos) => {
      alla.write(datos);
      if (!/\bcommit\b/i.test(datos.toString('latin1'))) return;
      alla.removeAllListeners('data');
      setTimeout(() => void (aqui.resetAndDestroy(), alla.end()), 100);
    });
    alla.on('error', () => undefined).on('data', (datos) => aqui.write(datos));
  });
  await new Promise<void>((listo) => paso.listen(0, '127.0.0.1', listo));
  const porElPaso = new URL(directa);
  porElPaso.hostname = '127.0.0.1';
  porElPaso.port = String((paso.address() as AddressInfo).port);
  process.env['DATABASE_URL'] = porElPaso.href;
  try {
    let suya = '';
    const sinRespuesta = conTransaccion(async (tx) => {
      suya = (await sql<{ cual: string }>`select pg_current_xact_id()::text as cual`.execute(tx)).rows[0]?.cual ?? '';
    });
    expect(await fallaPorElCorte(sinRespuesta)).toBe(true);
    process.env['DATABASE_URL'] = directa;
    await cerrarDb();
    const { rows } = await sql<{ como: string }>`select pg_xact_status(${suya}::text::xid8) as como`.execute(obtenerDb());
    expect(rows[0]?.como).toBe('committed');
    expect(tumbaria).toEqual([]);
  } finally {
    process.env['DATABASE_URL'] = directa;
    paso.close();
  }
});
