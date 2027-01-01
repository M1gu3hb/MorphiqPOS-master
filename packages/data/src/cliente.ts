import { attachDatabasePool } from '@vercel/functions';
import { Kysely, type Transaction } from 'kysely';
import pg from 'pg';

import { PostgresConLimite } from './con-limite.ts';
import type { Esquema } from './esquema.ts';
import { registrar } from './observabilidad.ts';
import { tlsPara } from './tls.ts';

/** El único punto que abre una conexión a Postgres. */

// Cómo se leen tres tipos, antes de abrir nada:
//   · int8: el dinero son centavos `bigint`; por omisión `pg` los da como texto.
//   · numeric: cantidades con decimales; pasarlas a `number` pierde precisión.
//   · date: un día del calendario; `pg` lo haría un instante y en México se correría un día.
const INT8 = 20;
const NUMERIC = 1700;
const DATE = 1082;
pg.types.setTypeParser(INT8, (valor: string) => BigInt(valor));
pg.types.setTypeParser(NUMERIC, (valor: string) => valor);
pg.types.setTypeParser(DATE, (valor: string) => valor);

const CONEXIONES_POR_OMISION = 10;

/**
 * Cuánto se guarda una conexión sin uso. En Vercel la función sigue encendida, y se cobra, hasta que se cierra la última: con
 * 10 s bastaba una consulta cada 10 s para que no se apagara nunca. Medio segundo alcanza para que lo que se pide seguido
 * use la misma.
 */
const ESPERA_SIN_USO_MS = 500;

/** Cada función de Vercel abre su propio grupo; `MORPHIQPOS_DB_POOL_MAX` lo baja donde haga falta. */
function maximoDeConexiones(): number {
  const pedido = Number.parseInt(process.env['MORPHIQPOS_DB_POOL_MAX'] ?? '', 10);
  return Number.isInteger(pedido) && pedido > 0 ? pedido : CONEXIONES_POR_OMISION;
}

/** La configuración de una conexión. La usan también los guiones, para tener el mismo TLS. */
export function configuracionDe(cadena: string): pg.PoolConfig {
  const ssl = tlsPara(cadena);
  return {
    connectionString: cadena,
    max: maximoDeConexiones(),
    // Menos de lo que aguanta el intermediario de Supabase: si cierra él primero, la siguiente
    // consulta se encuentra una conexión muerta.
    idleTimeoutMillis: ESPERA_SIN_USO_MS,
    keepAlive: true,
    keepAliveInitialDelayMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    ...(ssl === false ? {} : { ssl }),
    application_name: 'morphiqpos',
  };
}

let db: Kysely<Esquema> | undefined;

/** La base. Se abre en el primer uso: importar este archivo no conecta a nada. */
export function obtenerDb(): Kysely<Esquema> {
  if (db !== undefined) return db;
  const cadena = process.env['DATABASE_URL'];
  if (cadena === undefined || cadena === '') throw new Error('Falta DATABASE_URL.');

  const pool = new pg.Pool(configuracionDe(cadena));
  // En Vercel la función se congela entre peticiones y las conexiones ociosas no se cierran a tiempo.
  // Esto la mantiene despierta hasta que se cierren. Fuera de Vercel no hace nada.
  attachDatabasePool(pool);
  // Un corte que nadie escucha tumba el proceso entero, con todo lo que esté atendiendo.
  pool.on('connect', escucharElCorte);
  // De la que estaba sin usar avisa además el grupo. Ya quedó anotado.
  pool.on('error', () => undefined);

  db = new Kysely<Esquema>({ dialect: new PostgresConLimite({ pool }) });
  return db;
}

/**
 * Desde que se abre y mientras dure: el grupo sólo escucha a las que nadie usa. Lo anota una vez, sin el error, que trae datos.
 * La consulta que iba falla sola, y el grupo tira la conexión.
 */
function escucharElCorte(conexion: pg.PoolClient): void {
  let anotado = false;
  conexion.on('error', () => {
    if (!anotado) registrar({ nivel: 'error', modulo: 'postgres', mensaje: 'Se cortó una conexión con la base.' });
    anotado = true;
  });
}

/** Cierra las conexiones. Lo usan las pruebas y los guiones. */
export async function cerrarDb(): Promise<void> {
  const abierta = db;
  db = undefined;
  await abierta?.destroy();
}

export type Transaccion = Transaction<Esquema>;

/**
 * Corre `fn` en una transacción: queda todo o no queda nada, y el error sube.
 *
 * El `read write` va explícito porque el intermediario de Supabase comparte conexiones, y una que
 * alguien dejó en «sólo lectura» haría fallar la escritura.
 */
export async function conTransaccion<T>(fn: (tx: Transaccion) => Promise<T>): Promise<T> {
  return obtenerDb().transaction().setAccessMode('read write').execute(fn);
}
