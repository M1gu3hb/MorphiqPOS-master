import { ESCALA_CANTIDAD, aDiezmilesimas } from '../dinero/escala.ts';
import { PUNTOS_BASE_100, redondear } from '../dinero/redondeo.ts';
import { centavos, type Centavos } from '../dinero/centavos.ts';
import type { Cantidad } from './cantidad.ts';

/**
 * Diezmilésimas de centavo por unidad base, entero. La leche a 2.4 centavos el mililitro es `24000`.
 *
 * En centavos enteros un gramo de sal costaría cero y el margen mentiría siempre hacia el mismo lado.
 */
export type CostoExacto = number;

/** `null` no es cero: sin costo se dice «sin costo». */
export const valorDe = (costo: CostoExacto | null, cantidad: Cantidad): Centavos | null =>
  costo === null
    ? null
    : redondear(BigInt(costo) * aDiezmilesimas(cantidad), ESCALA_CANTIDAD * ESCALA_CANTIDAD);

/** El costo por unidad base de algo que costó `total` y trae `cantidad`. */
export const costoPor = (total: bigint, cantidad: Cantidad): CostoExacto =>
  Number(redondear(total * ESCALA_CANTIDAD * ESCALA_CANTIDAD, aDiezmilesimas(cantidad)));

/** Lo que cuesta tras una compra: el promedio de lo que había y lo que llegó. Si no había nada, o no tenía costo, el de la compra; un regalo no borra el que ya se sabía. */
export function costoTrasComprar(
  antes: { readonly existencia: Cantidad | null; readonly costo: CostoExacto | null },
  llega: Cantidad,
  total: bigint,
): CostoExacto {
  const hay = antes.existencia === null ? 0n : aDiezmilesimas(antes.existencia);
  if (antes.costo !== null && hay <= 0n && total === 0n) return antes.costo;
  if (antes.costo === null || hay <= 0n) return costoPor(total, llega);
  const vale = BigInt(antes.costo) * hay + total * ESCALA_CANTIDAD * ESCALA_CANTIDAD;
  return Number(redondear(vale, hay + aDiezmilesimas(llega)));
}

/** Lo que queda del precio, en puntos base. `null`: sin costo o sin precio. */
export const margenPb = (precio: bigint, costo: bigint | null): number | null =>
  costo === null || precio <= 0n
    ? null
    : Number(redondear((precio - costo) * BigInt(PUNTOS_BASE_100), precio));

const CINCO_PESOS = 500n;

/** El precio con el que queda ese margen, hacia arriba y cerrado en cinco pesos. */
export function precioParaMargen(costo: bigint, margen: number): Centavos {
  const queda = BigInt(PUNTOS_BASE_100 - margen) * CINCO_PESOS;
  return centavos(((costo * BigInt(PUNTOS_BASE_100) + queda - 1n) / queda) * CINCO_PESOS);
}
