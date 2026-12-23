import { obtenerDb, type Transaccion } from '@morphiqpos/data';
import { sql } from 'kysely';

/** Dos acciones a la vez, sin depender de cuál llega primero a la base. */

/** Vuelve cuando otra conexión está detenida por ésa, o a los diez segundos. */
export async function alguienEspera(aQuien: number): Promise<void> {
  for (let intento = 0; intento < 500; intento += 1) {
    const { rows } = await sql`
      select 1 from pg_stat_activity where ${aQuien}::int = any(pg_blocking_pids(pid))
    `.execute(obtenerDb());
    if (rows.length > 0) return;
    await new Promise((listo) => setTimeout(listo, 20));
  }
}

export async function miConexion(tx: Transaccion): Promise<number> {
  const { rows } = await sql<{ yo: number }>`select pg_backend_pid() as yo`.execute(tx);
  return rows[0]?.yo ?? 0;
}

/**
 * Hace la primera y, cuando ya sólo le falta guardarse, empieza la segunda. La primera se guarda hasta que la
 * segunda la esté esperando o haya terminado sin esperarla.
 */
export async function mientrasGuarda<A, B>(
  primera: (antesDeGuardar: (tx: Transaccion) => Promise<void>) => Promise<A>,
  segunda: () => Promise<B>,
): Promise<readonly [A, B]> {
  let otra: Promise<B> | undefined;
  const una = await primera(async (tx) => {
    const yo = await miConexion(tx);
    otra ??= segunda();
    await Promise.race([otra, alguienEspera(yo)]);
  });
  return [una, await (otra ?? segunda())];
}
