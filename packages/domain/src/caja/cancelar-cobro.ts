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
  /** Lo que la cuenta dice que se cobró, sin la propina. */
  readonly cobradoCentavos: bigint;
  readonly yaCancelada: boolean;
  readonly motivo: string;
}

/**
 * Lo que se devuelve, renglón por renglón. Si ya estaba cancelada no devuelve nada: dos toques, o dos
 * aparatos, no sacan el dinero dos veces. Una que se cobró en ceros se cancela sin devolver nada; si dice
 * que se cobró algo y no hay pagos, no se cancela: nadie sabría cuánto ni por dónde regresarlo.
 *
 * `enCajonCentavos` es lo que debería haber en la caja que devuelve.
 */
export function cancelarCobro(cobro: CobroPorCancelar, enCajonCentavos: bigint): readonly PagoEnCaja[] {
  if (cobro.yaCancelada) return [];
  exigirMotivo(cobro.motivo, 'Di por qué se cancela.');
  if (cobro.pagos.length === 0 && cobro.cobradoCentavos > 0n) {
    throw new ErrorDominio(
      CODIGOS_ERROR.TRANSICION_INVALIDA,
      'Esa cuenta dice que ya se cobró, pero no tiene ningún pago que devolver: no se cancela desde aquí.',
      { cobradoCentavos: String(cobro.cobradoCentavos) },
    );
  }
  const enBilletes = cobro.pagos
    .filter((p) => p.metodo === 'efectivo')
    .reduce((suma, p) => suma + p.montoCentavos + p.propinaCentavos, 0n);
  exigirEfectivo(enBilletes, enCajonCentavos);
  return cobro.pagos.map((p) => ({ ...p }));
}
