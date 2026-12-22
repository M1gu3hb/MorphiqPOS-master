import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { exigirMotivo } from '../motivo.ts';
import type { PagoEnCaja } from './corte.ts';
import { exigirEfectivo } from './movimientos.ts';

/**
 * Cancelar una cuenta ya cobrada: se devuelve TODO lo que se pagó, con su propina y por donde entró.
 *
 * Lo devuelto se anota aparte y el pago original no se toca. Así, si la venta es de ayer, el corte de
 * ayer no cambia: el dinero sale, y se resta, de la caja que lo devuelve hoy.
 */

export interface CobroPorCancelar {
  /** Los pagos de la cuenta, tal como se cobraron. */
  readonly pagos: readonly PagoEnCaja[];
  readonly yaCancelada: boolean;
  readonly motivo: string;
}

/**
 * Lo que se devuelve, renglón por renglón. Si ya estaba cancelada no devuelve nada: dos toques, o dos
 * aparatos, no sacan el dinero dos veces.
 *
 * `enCajonCentavos` es lo que debería haber en la caja que devuelve.
 */
export function cancelarCobro(cobro: CobroPorCancelar, enCajonCentavos: bigint): readonly PagoEnCaja[] {
  if (cobro.yaCancelada) return [];
  exigirMotivo(cobro.motivo, 'Di por qué se cancela.');
  if (cobro.pagos.length === 0) {
    throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, 'Esa cuenta no tiene ningún pago que devolver.');
  }
  const enBilletes = cobro.pagos
    .filter((p) => p.metodo === 'efectivo')
    .reduce((suma, p) => suma + p.montoCentavos + p.propinaCentavos, 0n);
  exigirEfectivo(enBilletes, enCajonCentavos);
  return cobro.pagos.map((p) => ({ ...p }));
}
