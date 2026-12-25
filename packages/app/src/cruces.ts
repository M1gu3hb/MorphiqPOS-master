import { codigoDe } from './observabilidad.ts';

/**
 * Postgres abortó una de dos transacciones que se cruzaron (interbloqueo, serialización, espera de
 * candado). La que pierde no dejó nada, así que repetirla es seguro. Otro error no mejora repitiéndose.
 */
const CRUCES: ReadonlySet<string | null> = new Set(['40P01', '40001', '55P03']);
const INTENTOS = 3;
export const SE_CRUZO = 'Alguien más estaba cambiando lo mismo. Vuelve a intentarlo.';

export const esCruce = (error: unknown): boolean => CRUCES.has(codigoDe(error));

export const esperarDeVerdad = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

export async function repitiendoSiSeCruza<T>(
  fn: () => Promise<T>,
  esperar: (milisegundos: number) => Promise<void> = esperarDeVerdad,
): Promise<T> {
  for (let intento = 1; ; intento += 1) {
    try {
      return await fn();
    } catch (error) {
      if (intento >= INTENTOS || !esCruce(error)) throw error;
      // Desigual a propósito: si las dos repiten a la vez, se vuelven a cruzar.
      await esperar(15 * intento + Math.floor(Math.random() * 25));
    }
  }
}
