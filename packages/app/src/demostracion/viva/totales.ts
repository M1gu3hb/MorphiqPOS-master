import { aplicarPorcentaje, centavos, porCantidad, repartirPorPesos } from '@morphiqpos/domain/dinero';
import { calcularTotales, repartirDescuento, type ReglaImpuesto } from '@morphiqpos/domain/venta';

/**
 * Lo que suma una cuenta ya terminada, con las mismas piezas del dominio que `venta/recalcular.ts`. Su prueba recalcula por
 * aquel camino cuentas escritas con éste, y no puede cambiar ni un centavo.
 */

export interface PorSumar {
  readonly subtotalCentavos: bigint;
  readonly costoCentavos: bigint;
  readonly cantidad: number;
}

export interface Sumado {
  readonly renglones: readonly { readonly descuento: bigint; readonly total: bigint; readonly utilidad: bigint }[];
  readonly subtotal: bigint;
  readonly descuento: bigint;
  readonly impuestos: bigint;
  readonly total: bigint;
  readonly costo: bigint;
  readonly utilidad: bigint;
  readonly margenBp: number;
}

const CIEN = 10_000n;

export const descuentoDe = (base: bigint, puntosBase: number): bigint => aplicarPorcentaje(centavos(base), puntosBase);

export function sumar(renglones: readonly PorSumar[], descuentoCentavos: bigint, impuesto: ReglaImpuesto): Sumado {
  const reparto = repartirDescuento(descuentoCentavos, renglones.map((uno) => uno.subtotalCentavos));
  const lineas = renglones.map((uno, i) => ({
    subtotalCentavos: centavos(uno.subtotalCentavos),
    descuentoCentavos: centavos(reparto[i] ?? 0n),
    costoCentavos: porCantidad(centavos(uno.costoCentavos), String(uno.cantidad)),
  }));
  const totales = calcularTotales(lineas, impuesto);
  const netos = lineas.map((linea) => linea.subtotalCentavos - linea.descuentoCentavos);
  const ivas = repartirPorPesos(impuesto.incluidoEnPrecio ? totales.impuestosCentavos : centavos(0n), netos.map(Number));
  const venta = totales.totalCentavos - totales.impuestosCentavos;
  const utilidad = venta - totales.costoTotalCentavos;
  return {
    renglones: lineas.map(({ descuentoCentavos, costoCentavos }, i) => ({
      descuento: descuentoCentavos,
      total: netos[i] ?? 0n,
      utilidad: (netos[i] ?? 0n) - (ivas[i] ?? 0n) - costoCentavos,
    })),
    subtotal: totales.subtotalCentavos,
    descuento: totales.descuentoCentavos,
    impuestos: totales.impuestosCentavos,
    total: totales.totalCentavos,
    costo: totales.costoTotalCentavos,
    utilidad,
    margenBp: venta === 0n ? 0 : Math.max(-1_000_000, Number((utilidad * CIEN) / venta)),
  };
}
