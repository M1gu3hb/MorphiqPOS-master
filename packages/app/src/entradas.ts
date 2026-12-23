import { z } from 'zod';

/** Las piezas con que se arman las entradas. El dinero va en centavos, como entero. */

/** Diez millones de pesos: más que eso es un dedo pesado, y cabe entero en un número. */
export const TOPE_CENTAVOS = 1_000_000_000;

export const id = z.uuid();
export const centavosEntrada = z.number().int().min(0).max(TOPE_CENTAVOS);
export const personasEntrada = z.number().int().min(1).max(99);
export const piezasEntrada = z.number().int().min(1).max(999);
export const motivoEntrada = z.string().trim().min(3).max(200);
export const notaEntrada = z
  .string()
  .trim()
  .max(200)
  .transform((texto) => (texto === '' ? null : texto));

/** Un importe para la pantalla: un número entero de centavos. La respuesta se guarda como JSON. */
export function aNumero(centavos: bigint): number {
  const numero = Number(centavos);
  if (!Number.isSafeInteger(numero)) throw new Error('Un importe no cabe en un número entero.');
  return numero;
}

const PESOS = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/** Un importe dentro de un mensaje: «$1,234.50». */
export const enPesos = (centavos: bigint): string => PESOS.format(aNumero(centavos) / 100);
