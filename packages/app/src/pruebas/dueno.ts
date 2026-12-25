import { cerrarDb, conTransaccion, type Transaccion } from '@morphiqpos/data';
import { vi } from 'vitest';

/** Lo que sólo puede el dueño de la base, y la app no. */
export async function comoDueno<T>(hacer: (tx: Transaccion) => Promise<T>): Promise<T> {
  await cerrarDb();
  vi.stubEnv('DATABASE_URL', process.env['MOTOR_PRUEBAS_DUENO']);
  try {
    return await conTransaccion(hacer);
  } finally {
    await cerrarDb();
    vi.unstubAllEnvs();
  }
}
