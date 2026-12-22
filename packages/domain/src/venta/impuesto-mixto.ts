import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { CERO, restar, sumar, type Centavos } from '../dinero/index.ts';
import { impuestoDe } from './totales.ts';

/**
 * El IVA de una cuenta con tasas distintas: la comida al 16 % y, por ejemplo, un producto empacado
 * al 0 %. Se junta lo de cada tasa y se redondea una sola vez por tasa: redondear renglón por
 * renglón hace que el papel no sume.
 *
 * Con una sola tasa da lo mismo que `calcularTotales`, centavo por centavo.
 */

export interface ImporteConTasa {
  /** Ya con su descuento restado. */
  readonly importeCentavos: Centavos;
  /** En puntos base: 1600, 800 o 0. */
  readonly tasaPuntosBase: number;
}

export interface BloqueDeTasa {
  readonly tasaPuntosBase: number;
  /** Sin impuesto. */
  readonly baseCentavos: Centavos;
  readonly ivaCentavos: Centavos;
}

export interface DesgloseDeIva {
  /** Uno por tasa, de menor a mayor: el papel siempre los dice en el mismo orden. */
  readonly porTasa: readonly BloqueDeTasa[];
  readonly baseCentavos: Centavos;
  readonly ivaCentavos: Centavos;
  readonly totalCentavos: Centavos;
}

export function desglosarIva(
  importes: readonly ImporteConTasa[],
  incluidoEnPrecio: boolean,
): DesgloseDeIva {
  const juntos = new Map<number, Centavos>();
  for (const { importeCentavos, tasaPuntosBase } of importes) {
    if (importeCentavos < 0n) {
      throw new ErrorDominio(
        CODIGOS_ERROR.IMPORTE_INVALIDO,
        'El importe de un renglón no puede ser negativo.',
        { recibido: String(importeCentavos) },
      );
    }
    juntos.set(tasaPuntosBase, sumar(juntos.get(tasaPuntosBase) ?? CERO, importeCentavos));
  }

  const porTasa = [...juntos]
    .sort(([a], [b]) => a - b)
    .map(([tasaPuntosBase, importe]): BloqueDeTasa => {
      const ivaCentavos = impuestoDe(importe, { tasaPuntosBase, incluidoEnPrecio });
      const baseCentavos = incluidoEnPrecio ? restar(importe, ivaCentavos) : importe;
      return { tasaPuntosBase, baseCentavos, ivaCentavos };
    });
  const baseCentavos = porTasa.reduce((t, b) => sumar(t, b.baseCentavos), CERO);
  const ivaCentavos = porTasa.reduce((t, b) => sumar(t, b.ivaCentavos), CERO);
  return { porTasa, baseCentavos, ivaCentavos, totalCentavos: sumar(baseCentavos, ivaCentavos) };
}
