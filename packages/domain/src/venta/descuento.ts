import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { aplicarPorcentaje, centavos, repartirPorPesos, type Centavos } from '../dinero/index.ts';

/**
 * Cuánto puede descontar cada puesto sin pedir permiso, quién se lo puede autorizar y qué pasa con
 * el descuento cuando la cuenta cambia.
 */

export interface TopeDePuesto {
  /** En puntos base, enteros: 1000 = 10 %. */
  readonly topeBp: number;
  /** Además, un tope en dinero. `null` si el negocio no puso: el de fábrica es sólo en porcentaje. */
  readonly topeCentavos: bigint | null;
}

export interface SolicitudDeDescuento {
  /** Lo que suma la cuenta ANTES de cualquier descuento. */
  readonly baseCentavos: bigint;
  readonly descuentoCentavos: bigint;
  readonly tope: TopeDePuesto;
}

export type VeredictoDescuento =
  | { readonly veredicto: 'libre' }
  | {
      readonly veredicto: 'requiere_autorizacion';
      /** Cuál tope se pasó: es lo que la pantalla tiene que decir. */
      readonly porque: 'importe' | 'porcentaje';
    };

/** ¿Este puesto lo aplica solo, o hace falta el PIN de alguien con más tope? */
export function evaluarDescuento({
  baseCentavos,
  descuentoCentavos,
  tope,
}: SolicitudDeDescuento): VeredictoDescuento {
  if (baseCentavos <= 0n) {
    throw new ErrorDominio(CODIGOS_ERROR.ORDEN_VACIA, 'No hay nada en la cuenta a qué descontarle.');
  }
  if (descuentoCentavos <= 0n || descuentoCentavos > baseCentavos) {
    throw new ErrorDominio(
      CODIGOS_ERROR.DESCUENTO_INVALIDO,
      'El descuento tiene que ser mayor que cero y no pasar de lo que suma la cuenta.',
      { baseCentavos: String(baseCentavos), descuentoCentavos: String(descuentoCentavos) },
    );
  }
  const porque = topeQueSePasa(descuentoCentavos, baseCentavos, tope);
  return porque === null ? { veredicto: 'libre' } : { veredicto: 'requiere_autorizacion', porque };
}

/**
 * ¿Lo cubre ENTERO con su propio tope quien lo autoriza? Tener «más tope» que quien lo pide no
 * basta. Lo que no es un descuento —cero, negativo o mayor que la cuenta— no lo autoriza nadie.
 */
export function puedeAutorizar(
  descuentoCentavos: bigint,
  baseCentavos: bigint,
  tope: TopeDePuesto,
): boolean {
  if (descuentoCentavos <= 0n || descuentoCentavos > baseCentavos) return false;
  return topeQueSePasa(descuentoCentavos, baseCentavos, tope) === null;
}

/**
 * El tope en porcentaje vale lo mismo, redondeado igual, que ese porcentaje aplicado a la cuenta:
 * quien puede dar 10 % no necesita permiso para el 10 % de $33.35, que son $3.34. Un centavo más, sí.
 */
function topeQueSePasa(
  descuento: bigint,
  base: bigint,
  { topeBp, topeCentavos }: TopeDePuesto,
): 'importe' | 'porcentaje' | null {
  if (!Number.isSafeInteger(topeBp) || topeBp < 0) {
    throw new ErrorDominio(
      CODIGOS_ERROR.DINERO_PORCENTAJE_INVALIDO,
      'El tope de descuento va en puntos base, enteros y desde cero: 10 % es 1000.',
      { recibido: String(topeBp) },
    );
  }
  // Primero el dinero: «tu tope son $50» se entiende sin hacer cuentas.
  if (topeCentavos !== null && descuento > topeCentavos) return 'importe';
  return descuento > aplicarPorcentaje(centavos(base), topeBp) ? 'porcentaje' : null;
}

export type PorqueSeQuita =
  | 'lleva_la_venta_entera'
  | 'ya_no_cabe_en_el_tope'
  | 'sin_quien_lo_respalde';

/**
 * Si la cuenta cambió, ¿su descuento se conserva? `null` es que sí; lo demás, por qué se quita.
 *
 * Un descuento se autoriza para UNA cuenta: $50 de $500 caben en el 10 %; los mismos $50, cuando ya
 * sólo quedan $84, no los autorizó nadie. Se conserva entero o se quita, y quien cobra lo vuelve a pedir;
 * sólo si fue la carta la que bajó, se queda en lo que ese tope deja (`recalcularCuenta`).
 *
 * `respaldo` son los topes de quienes lo autorizaron. Es una lista porque al unir cuentas se juntan
 * los de todas, y el descuento tiene que caber en CADA uno. Vacía, o con un `null` (ya no se sabe
 * quién fue), es sin respaldo.
 */
export function porQueSeQuitaElDescuento(
  descuentoCentavos: bigint,
  baseNuevaCentavos: bigint,
  respaldo: readonly (TopeDePuesto | null)[],
): PorqueSeQuita | null {
  if (descuentoCentavos <= 0n) return null;
  if (descuentoCentavos >= baseNuevaCentavos) return 'lleva_la_venta_entera';
  const topes = respaldo.filter((t) => t !== null);
  if (topes.length === 0 || topes.length < respaldo.length) return 'sin_quien_lo_respalde';
  return topes.every((t) => puedeAutorizar(descuentoCentavos, baseNuevaCentavos, t))
    ? null
    : 'ya_no_cabe_en_el_tope';
}

/**
 * El descuento de la cuenta repartido entre sus renglones, en proporción a lo que cuesta cada uno.
 * Suma exacto, y a ningún renglón le toca más de lo que vale.
 */
export function repartirDescuento(
  descuentoCentavos: bigint,
  importesCentavos: readonly bigint[],
): Centavos[] {
  const base = importesCentavos.reduce((suma, importe) => suma + importe, 0n);
  if (descuentoCentavos < 0n || descuentoCentavos > base) {
    throw new ErrorDominio(
      CODIGOS_ERROR.DESCUENTO_INVALIDO,
      'El descuento no puede ser negativo ni pasar de lo que suma la cuenta.',
      { baseCentavos: String(base), descuentoCentavos: String(descuentoCentavos) },
    );
  }
  return repartirPorPesos(centavos(descuentoCentavos), importesCentavos.map(Number));
}
