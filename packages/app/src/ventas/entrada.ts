import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { z } from 'zod';

import { Rechazo } from '../fallos.ts';

/** Lo que comparten las correcciones de una venta. */

export const versionEntrada = z.number().int().min(1);

export const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, mensaje);

/** Dos aparatos no le hacen algo a la vez: el segundo ve primero lo que hizo el otro. */
export function exigirVersion(guardada: number, vista: number): void {
  if (guardada === vista) return;
  throw new Rechazo('CONFLICTO_ESTADO', 'conflicto', {
    codigo: 'CONFLICTO_ESTADO',
    mensaje: 'Alguien más le hizo algo a esta venta mientras la veías. Revísala otra vez.',
    datos: { version: guardada },
  });
}
