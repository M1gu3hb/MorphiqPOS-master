import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoPapeles } from '@morphiqpos/data';
import { fechaYHoraDelNegocio } from '@morphiqpos/domain/tiempo';
import { z } from 'zod';

import type { Ajustes } from '../ajustes.ts';
import { masDias } from '../inventario/ritmo.ts';
import type { Contexto } from '../mesas/apartar.ts';

/** Los días de una nota: el suyo y el de pagarla. */

/** '2026-12-23', como día del negocio. */
export const fechaEntrada = z.iso.date();

/** Más atrás es un año mal tecleado. */
const DIAS_ATRAS = 366;
const DIAS_PARA_PAGAR = 366;

const fechaMala = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);

/** El instante en que llegó. Una nota de otro día no compite con lo que se contó después de ese día. */
export async function cuandoLlego({ tx, ahora }: Contexto, { hoy, zona }: Ajustes, fecha: string): Promise<Date> {
  // De madrugada el día de trabajo sigue siendo el de ayer, y la nota trae la fecha del calendario: valen las dos.
  if (fecha > fechaYHoraDelNegocio(ahora, zona).slice(0, 10)) throw fechaMala('Esa fecha todavía no llega.');
  if (fecha < masDias(hoy, -DIAS_ATRAS)) throw fechaMala('Esa fecha es de hace más de un año. Revisa el año.');
  return fecha >= hoy ? ahora : repoPapeles.mediodiaDe(tx, fecha, zona);
}

/** Cuándo vence lo que se queda a deber. Pagado completo, nunca. */
export function vencimiento(debe: bigint, venceEn: string | null, fecha: string): string | null {
  if (debe < 0n) throw fechaMala('Se está pagando más de lo que dice el total.');
  if (debe === 0n) return null;
  if (venceEn === null) throw fechaMala('Falta decir qué día se paga lo que se queda a deber.');
  if (venceEn < fecha) throw fechaMala('No puede vencer antes de la fecha de la nota.');
  if (venceEn > masDias(fecha, DIAS_PARA_PAGAR)) throw fechaMala('Vence en más de un año. Revisa el año.');
  return venceEn;
}
