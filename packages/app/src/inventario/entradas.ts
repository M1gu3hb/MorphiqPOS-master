import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { z } from 'zod';

import { id } from '../entradas.ts';

/** Las piezas con que se arman las entradas del almacén. Una cantidad es texto: nunca pasa por un `number`. */

const FORMA = /^\d{1,8}(?:\.\d{1,4})?$/;

/** Lo que cabe: ocho cifras y cuatro decimales. */
export const cantidadOCero = z.string().trim().regex(FORMA);
export const cantidadEntrada = cantidadOCero.refine((texto) => Number(texto) > 0);
export const unidadEntrada = z.enum(['g', 'ml', 'pieza']);
export const mermaEntrada = z.number().int().min(0).max(9_900);
export const versionEntrada = z.number().int().min(1);
export const nombreEntrada = z.string().trim().min(1).max(80);
/** Cuándo pasó. Sin señal, llega después. */
export const instanteEntrada = z.iso.datetime({ offset: true });
export const idONulo = id.nullable();

/** Lo que cabe en la base. Una multiplicación puede pasarse aunque sus dos partes quepan. */
const LO_MAS = 100_000_000;

/** La cantidad ya multiplicada, si se puede guardar. Con `siEsCero`, tampoco puede quedar en cero. */
export function queQuepa(cantidad: string, siEsCero?: string): string {
  const mal = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);
  if (Number(cantidad) >= LO_MAS) throw mal('Esa cantidad es demasiado grande. Revísala.');
  if (siEsCero !== undefined && Number(cantidad) === 0) throw mal(siEsCero);
  return cantidad;
}
