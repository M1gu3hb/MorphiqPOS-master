import type { Ajustes } from '../ajustes.ts';
import { elNegocioNo } from '../fallos.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';

/** Que el negocio deje cobrar a ese puesto. Decir que una tarjeta no pasó también es parte de cobrar. */
export function exigirQuienCobra({ venta }: Pick<Ajustes, 'venta'>, rol: string): void {
  if (venta.cobran === 'caja' && !DE_LA_CAJA.some((uno) => uno === rol)) {
    throw elNegocioNo('Aquí sólo cobra la caja.');
  }
}
