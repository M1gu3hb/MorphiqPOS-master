import { cerrarDb, conTransaccion, type Transaccion } from '@morphiqpos/data';
import { vi } from 'vitest';

import { mientrasGuarda } from './cruce.ts';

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

/**
 * El dueño deja algo a medio guardar y, mientras, alguien usa la app. Se guarda cuando lo de la app ya lo está esperando o acabó
 * sin esperarlo. Van por dos conexiones a la vez: la del dueño sale de otra copia del paquete de datos.
 */
export async function mientrasElDueno<T>(hacer: (tx: Transaccion) => Promise<unknown>, enLaApp: () => Promise<T>): Promise<T> {
  vi.resetModules();
  vi.stubEnv('DATABASE_URL', process.env['MOTOR_PRUEBAS_DUENO']);
  const suya = await import('@morphiqpos/data');
  suya.obtenerDb();
  vi.unstubAllEnvs();
  try {
    const [, otra] = await mientrasGuarda(
      (antesDeGuardar) =>
        suya.conTransaccion(async (tx) => {
          await hacer(tx);
          await antesDeGuardar(tx);
        }),
      enLaApp,
    );
    return otra;
  } finally {
    await suya.cerrarDb();
  }
}
