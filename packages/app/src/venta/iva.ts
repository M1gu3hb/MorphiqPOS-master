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
  readonly ordenId: string;
  /** Sin la propina. */
  readonly montoCentavos: bigint;
  /** Nulo si su cuenta no lo trae. */
  readonly ivaBp: number | null;
}

/**
 * El IVA de la venta de una caja, por tasa. Se saca por cuenta y no por pago: así una que se pagó entre tres
 * da lo mismo que dice su ticket.
 */
export function ivaDeLaVenta(
  cobros: readonly PagoConIva[],
  devoluciones: readonly PagoConIva[],
  sinAnotar: number,
): CorteEnPantalla['iva'] {
  const cuentas = new Map<string, { readonly tasa: number; readonly venta: bigint }>();
  const sumar = ({ ordenId, ivaBp }: PagoConIva, monto: bigint) => {
    const venta = (cuentas.get(ordenId)?.venta ?? 0n) + monto;
    cuentas.set(ordenId, { tasa: ivaBp ?? sinAnotar, venta });
  };
  for (const pago of cobros) sumar(pago, pago.montoCentavos);
  for (const pago of devoluciones) sumar(pago, -pago.montoCentavos);

  const tasas = [...new Set([...cuentas.values()].map(({ tasa }) => tasa))].sort((a, b) => b - a);
  return tasas
    .map((puntosBase) => {
      const suyas = [...cuentas.values()].filter(({ tasa }) => tasa === puntosBase);
      return {
        puntosBase,
        ventaCentavos: aNumero(suyas.reduce((suma, { venta }) => suma + venta, 0n)),
        impuestosCentavos: aNumero(
          suyas.reduce((suma, { venta }) => suma + ivaDentroDe(centavos(venta), puntosBase), 0n),
        ),
      };
    })
    .filter(({ ventaCentavos, impuestosCentavos }) => ventaCentavos !== 0 || impuestosCentavos !== 0);
}
