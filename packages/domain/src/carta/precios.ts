import { PUNTOS_BASE_100, redondear } from '../dinero/redondeo.ts';

/** Los precios de la carta: cómo se mueven varios a la vez y hasta dónde los pueden bajar sus opciones. */

/** En qué puede terminar un precio, en centavos. */
export const REDONDEOS = [100, 500, 1000] as const;

/** Cuánto sube o baja: por ciento, en puntos base, o una cantidad fija. */
export type CuantoCambia = { readonly puntosBase: number } | { readonly centavos: number };

/**
 * El precio con el cambio, terminado en lo que se pidió. El cierre nunca voltea lo que se pidió: una subida no baja
 * un precio ni al revés. Tampoco lo deja en cero; lo que ya era gratis se queda gratis.
 */
export function precioNuevo(antes: bigint, por: CuantoCambia, redondeo: bigint): bigint {
  if (antes === 0n) return 0n;
  const cien = BigInt(PUNTOS_BASE_100);
  const [exacto, entre, cambia] =
    'puntosBase' in por
      ? [antes * (cien + BigInt(por.puntosBase)), cien, por.puntosBase]
      : [antes + BigInt(por.centavos), 1n, por.centavos];
  const cerrado: bigint = redondear(exacto, entre * redondeo) * redondeo;
  if (cambia >= 0) return cerrado > antes ? cerrado : antes;
  const deMenos = cerrado > redondeo ? cerrado : redondeo;
  return deMenos < antes ? deMenos : antes;
}

/** Lo que se elige de un grupo, y lo que suma o resta cada opción. */
export interface GrupoConPrecios {
  readonly minimo: number;
  /** Nulo: las que quiera. */
  readonly maximo: number | null;
  readonly precios: readonly number[];
}

/** Lo menos que le puede sumar un grupo a un platillo; negativo si se lo puede bajar. */
export const loMenosQueSuma = ({ minimo, maximo, precios }: GrupoConPrecios): bigint =>
  [...precios]
    .sort((a, b) => a - b)
    .slice(0, maximo ?? precios.length)
    .filter((precio, lugar) => precio < 0 || lugar < minimo)
    .reduce((suma, precio) => suma + BigInt(precio), 0n);

/** ¿Hay una combinación de opciones que lo deje en cero o en menos? Es lo que Orden rechaza al pedirlo. */
export function quedaSinPrecio(precio: bigint, grupos: readonly GrupoConPrecios[]): boolean {
  const cambio = grupos.reduce((suma, grupo) => suma + loMenosQueSuma(grupo), 0n);
  return cambio < 0n && precio + cambio <= 0n;
}
