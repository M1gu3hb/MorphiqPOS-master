import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { centavos, restar, type Centavos } from '../dinero/index.ts';

export interface Apertura {
  readonly fondoCentavos: Centavos;
  /** Lo que el último corte dijo que dejaba. `null` si no hay corte anterior o no lo dijo. */
  readonly esperadoCentavos: Centavos | null;
  /** Lo que hay menos lo que se dejó: positivo sobra, negativo falta. */
  readonly diferenciaCentavos: Centavos;
}

/**
 * Abrir con fondo. Abre con lo que hay de verdad en el cajón, aunque no sea lo que dejó el último corte:
 * la diferencia se anota aquí para que no aparezca en la noche como faltante de quien abrió.
 */
export function abrirCaja(fondoCentavos: bigint | number, dejadoCentavos: bigint | null, yaAbierta: boolean): Apertura {
  if (yaAbierta) throw new ErrorDominio(CODIGOS_ERROR.CAJA_YA_ABIERTA, 'Esa caja ya está abierta.');
  const fondo = centavos(fondoCentavos);
  if (fondo < 0n) throw new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, 'El fondo no puede ser negativo.');
  const esperado = dejadoCentavos === null ? null : centavos(dejadoCentavos);
  return {
    fondoCentavos: fondo,
    esperadoCentavos: esperado,
    diferenciaCentavos: restar(fondo, esperado ?? fondo),
  };
}
