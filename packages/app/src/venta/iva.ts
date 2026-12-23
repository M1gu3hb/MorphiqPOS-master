import type { CorteEnPantalla } from '@morphiqpos/contracts';
import { centavos, negar, type Centavos } from '@morphiqpos/domain/dinero';
import { impuestoDe } from '@morphiqpos/domain/venta';

import { aNumero } from '../entradas.ts';

/** El IVA que ya va dentro de lo cobrado. Vale igual si el precio lo traía o si se sumó aparte. */
export function ivaDentroDe(cobrado: Centavos, tasaPuntosBase: number): Centavos {
  const deCuanto = (monto: Centavos) => impuestoDe(monto, { tasaPuntosBase, incluidoEnPrecio: true });
  return cobrado < 0n ? negar(deCuanto(negar(cobrado))) : deCuanto(cobrado);
}

interface PagoConIva {
  /** Sin la propina. */
  readonly montoCentavos: bigint;
  /** Lo que llevaba pagado su cuenta justo antes, en cualquier caja y ya sin lo devuelto. */
  readonly yaPagadoCentavos: bigint;
  /** Nulo si su cuenta no lo trae. */
  readonly ivaBp: number | null;
  /** De toda su cuenta. */
  readonly impuestosDeLaCuentaCentavos: bigint;
  readonly totalDeLaCuentaCentavos: bigint;
}

/** Las que se cobran en México. */
const CONOCIDAS = [1600, 800];

/**
 * La tasa de una cuenta y cuánto IVA lleva lo pagado de ella. La que no trae su tasa la hizo el motor viejo: se saca de
 * lo que se le cobró y nunca de los ajustes, que pueden haber cambiado después.
 */
function ivaDeSuCuenta({
  ivaBp,
  impuestosDeLaCuentaCentavos: impuestos,
  totalDeLaCuentaCentavos: total,
}: PagoConIva): { readonly tasa: number; readonly de: (pagado: bigint) => bigint } {
  if (ivaBp !== null) return { tasa: ivaBp, de: (pagado) => ivaDentroDe(centavos(pagado), ivaBp) };
  if (impuestos === 0n || total === impuestos) return { tasa: 0, de: () => 0n };
  const tasa =
    CONOCIDAS.find((una) => ivaDentroDe(centavos(total), una) === impuestos) ??
    Math.round((Number(impuestos) * 10_000) / Number(total - impuestos));
  // Si se cobró toda, el que está escrito, al centavo.
  return { tasa, de: (pagado) => (pagado === total ? impuestos : ivaDentroDe(centavos(pagado), tasa)) };
}

/**
 * El IVA de la venta de una caja, por tasa. Cada pago lleva lo que subió el IVA de su cuenta con él, y cada devolución
 * lo que bajó: así, se pague entre los que se pague y en las cajas que sea, suma lo que dice su ticket. El centavo que
 * falta lo toma el último, y lo que ya entró en un corte no cambia.
 */
export function ivaDeLaVenta(
  cobros: readonly PagoConIva[],
  devoluciones: readonly PagoConIva[],
): CorteEnPantalla['iva'] {
  const conSuIva = (pago: PagoConIva, venta: bigint) => {
    const { tasa, de } = ivaDeSuCuenta(pago);
    return { tasa, venta, iva: de(pago.yaPagadoCentavos + venta) - de(pago.yaPagadoCentavos) };
  };
  const todos = [
    ...cobros.map((pago) => conSuIva(pago, pago.montoCentavos)),
    ...devoluciones.map((pago) => conSuIva(pago, -pago.montoCentavos)),
  ];
  const tasas = [...new Set(todos.map(({ tasa }) => tasa))].sort((a, b) => b - a);
  return tasas
    .map((puntosBase) => {
      const suyos = todos.filter(({ tasa }) => tasa === puntosBase);
      return {
        puntosBase,
        ventaCentavos: aNumero(suyos.reduce((suma, { venta }) => suma + venta, 0n)),
        impuestosCentavos: aNumero(suyos.reduce((suma, { iva }) => suma + iva, 0n)),
      };
    })
    .filter(({ ventaCentavos, impuestosCentavos }) => ventaCentavos !== 0 || impuestosCentavos !== 0);
}
