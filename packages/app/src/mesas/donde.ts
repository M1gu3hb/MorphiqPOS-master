import type { Ambito } from '@morphiqpos/contracts';

import { Rechazo } from '../fallos.ts';

/**
 * La sucursal de este aparato. No la hay cuando entra un dueño con varias en un aparato que todavía no es
 * de ninguna: primero elige cuál.
 */
export function sucursalDe({ sucursalId }: Pick<Ambito, 'sucursalId'>): string {
  if (sucursalId !== null) return sucursalId;
  throw new Rechazo('CONFLICTO_ESTADO', null, {
    codigo: 'CONFLICTO_ESTADO',
    mensaje: 'Este aparato todavía no es de ninguna sucursal.',
  });
}
