import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import {
  CERO,
  PUNTOS_BASE_100,
  aplicarPorcentaje,
  redondear,
  restar,
  sumar,
  type Centavos,
} from '../dinero/index.ts';

/**
 * Lo que suma una cuenta. Entran los renglones con su importe y todo lo demás se calcula aquí: no
 * hay forma de pasarle un total ya hecho.
 */

export interface LineaValorada {
  readonly subtotalCentavos: Centavos;
  /** El descuento del renglón, ya en centavos. */
  readonly descuentoCentavos?: Centavos;
  /** Lo que le costó al negocio el renglón completo. */
  readonly costoCentavos?: Centavos;
}

export interface ReglaImpuesto {
  /** En puntos base, enteros: 1600 = 16 %. */
  readonly tasaPuntosBase: number;
  /** `true`: el precio ya trae el impuesto y sólo se separa. `false`: se suma encima. */
  readonly incluidoEnPrecio: boolean;
}

export interface TotalesOrden {
  readonly subtotalCentavos: Centavos;
  readonly descuentoCentavos: Centavos;
  readonly impuestosCentavos: Centavos;
  readonly totalCentavos: Centavos;
  readonly costoTotalCentavos: Centavos;
  /** Total menos costo, **con el impuesto adentro**. Lo que de verdad gana: esto menos los impuestos. */
  readonly utilidadCentavos: Centavos;
  /** La utilidad sobre el total, en puntos base: 2500 = 25 %. */
  readonly margenBp: number;
}

export function calcularTotales(
  lineas: readonly LineaValorada[],
  impuesto: ReglaImpuesto,
): TotalesOrden {
  let subtotal = CERO;
  let descuento = CERO;
  let costo = CERO;
  for (const linea of lineas) {
    subtotal = sumar(subtotal, noNegativo(linea.subtotalCentavos, 'importe'));
    descuento = sumar(descuento, descuentoDelRenglon(linea));
    costo = sumar(costo, noNegativo(linea.costoCentavos ?? CERO, 'costo'));
  }

  const consumo = restar(subtotal, descuento);
  const impuestos = impuestoDe(consumo, impuesto);
  const total = impuesto.incluidoEnPrecio ? consumo : sumar(consumo, impuestos);
  const utilidad = restar(total, costo);
  return {
    subtotalCentavos: subtotal,
    descuentoCentavos: descuento,
    impuestosCentavos: impuestos,
    totalCentavos: total,
    costoTotalCentavos: costo,
    utilidadCentavos: utilidad,
    margenBp: total === CERO ? 0 : Number((utilidad * BigInt(PUNTOS_BASE_100)) / total),
  };
}

/** El impuesto de un importe: el que ya trae dentro, o el que se le suma. */
export function impuestoDe(importe: Centavos, { tasaPuntosBase, incluidoEnPrecio }: ReglaImpuesto): Centavos {
  if (!Number.isSafeInteger(tasaPuntosBase) || tasaPuntosBase < 0) {
    throw new ErrorDominio(
      CODIGOS_ERROR.DINERO_PORCENTAJE_INVALIDO,
      'La tasa de impuesto va en puntos base, enteros y desde cero: 16 % es 1600.',
      { recibido: String(tasaPuntosBase) },
    );
  }
  return incluidoEnPrecio
    ? redondear(importe * BigInt(tasaPuntosBase), BigInt(PUNTOS_BASE_100 + tasaPuntosBase))
    : aplicarPorcentaje(importe, tasaPuntosBase);
}

/** Un descuento se acaba en su renglón: lo que le sobra no se come otro platillo. */
function descuentoDelRenglon({ subtotalCentavos, descuentoCentavos = CERO }: LineaValorada): Centavos {
  if (descuentoCentavos < 0n) {
    throw new ErrorDominio(
      CODIGOS_ERROR.DESCUENTO_INVALIDO,
      'Un descuento negativo subiría la cuenta.',
      { descuentoCentavos: String(descuentoCentavos) },
    );
  }
  return descuentoCentavos > subtotalCentavos ? subtotalCentavos : descuentoCentavos;
}

function noNegativo(monto: Centavos, que: string): Centavos {
  if (monto >= 0n) return monto;
  throw new ErrorDominio(
    CODIGOS_ERROR.IMPORTE_INVALIDO,
    `El ${que} de un renglón no puede ser negativo.`,
    { recibido: String(monto) },
  );
}
