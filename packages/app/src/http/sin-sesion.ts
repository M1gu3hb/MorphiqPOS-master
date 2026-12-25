import { obtenerDb, repoIdentidad, repoLimite } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import { esCruce, SE_CRUZO } from '../cruces.ts';
import { ErrorDeEntorno, type Entorno } from '../entorno.ts';
import { fallo } from '../errores.ts';
import type { Salida } from './puerta.ts';

/** Lo que comparten las rutas que se piden sin PIN: el teléfono de un comensal y el de una estación de cocina. */

/** El negocio sale de la configuración del servidor, nunca del teléfono. */
export async function elNegocio({ organizacion }: Entorno): Promise<string> {
  const organizacionId = await repoIdentidad.negocioPorSlug(obtenerDb(), organizacion);
  if (organizacionId === null) {
    throw new ErrorDeEntorno('ORGANIZACION no es un restaurante activo de esta base.');
  }
  return organizacionId;
}

export const bien = (
  datos: unknown,
  correlationId: string,
  cookies: readonly string[] = [],
): Salida => ({ resultado: { ok: true, datos, correlationId, reintento: false }, cookies });

/** Lo que mandó, si está bien escrito. */
export function leer<T>(esquema: ZodType<T>, entrada: unknown): T | null {
  const leido = esquema.safeParse(entrada);
  return leido.success ? leido.data : null;
}

/** Cuenta el intento. Si se pasó, contesta cuánto esperar. */
export async function siSePasa(
  topes: readonly repoLimite.Tope[],
  correlationId: string,
): Promise<Salida | null> {
  const rebasado = await repoLimite.contarIntento(topes);
  if (rebasado === null) return null;
  const { esperaSegundos } = rebasado;
  const error = { ...fallo('DEMASIADOS_INTENTOS'), datos: { esperaSegundos } };
  return { resultado: { ok: false, error, correlationId } };
}

/** Si tres veces se cruzó con otro, no se hizo nada: que lo vuelva a mandar con la misma clave. */
export async function siSeCruza(
  correlationId: string,
  hacer: () => Promise<Salida>,
): Promise<Salida> {
  try {
    return await hacer();
  } catch (error) {
    if (!esCruce(error)) throw error;
    const cruce = { codigo: 'CONFLICTO_ESTADO', mensaje: SE_CRUZO } as const;
    return { resultado: { ok: false, error: cruce, correlationId } };
  }
}
