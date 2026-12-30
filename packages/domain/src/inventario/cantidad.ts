import { ESCALA_CANTIDAD, aDiezmilesimas, deDiezmilesimas } from '../dinero/escala.ts';
import { redondear } from '../dinero/redondeo.ts';

/** Gramos, mililitros o piezas. Kilos y litros son sólo la manera de escribirlos. */
export type Unidad = 'g' | 'ml' | 'pieza';
export type UnidadEscrita = Unidad | 'kg' | 'L';

/** Decimal en texto, siempre en la unidad base y con cuatro decimales a lo más: `'1250.5'`. */
export type Cantidad = string;

const EN_GRANDE: Record<Unidad, string> = { g: 'kg', ml: 'L', pieza: '' };

/** Diezmilésimas a texto, sin ceros de más: `3500n` es `'0.35'`. */
export const aTexto = (diezmilesimas: bigint): Cantidad =>
  deDiezmilesimas(diezmilesimas).replace(/\.?0+$/, '');

/** Lo que se escribió en kilos o litros, en su unidad base. Exacto: 1.1 kg son 1100 g, no 1100.0000000000002. */
export const aBase = (cantidad: Cantidad, como: UnidadEscrita): Cantidad =>
  aTexto(aDiezmilesimas(cantidad) * (como === 'kg' || como === 'L' ? 1000n : 1n));

export const sumaDe = (...cantidades: readonly Cantidad[]): Cantidad =>
  aTexto(cantidades.reduce((s, c) => s + aDiezmilesimas(c), 0n));

/** `cantidad × cuantas`. Con `'-1'`, lo mismo pero saliendo. */
export const veces = (cantidad: Cantidad, cuantas: Cantidad): Cantidad =>
  aTexto(redondear(aDiezmilesimas(cantidad) * aDiezmilesimas(cuantas), ESCALA_CANTIDAD));

/**
 * Lo que toca a `estas` piezas de algo que gastó `gasto` entre `todas`, después de las que `ya` se contaron. En las partes que
 * sea, suman justo lo que gastó: cada una es la diferencia entre dos acumulados.
 */
export function parteDe(
  gasto: Cantidad,
  { todas, ya, estas }: { readonly todas: Cantidad; readonly ya: Cantidad; readonly estas: Cantidad },
): Cantidad {
  const hasta = (cuantas: bigint) => redondear(aDiezmilesimas(gasto) * cuantas, aDiezmilesimas(todas));
  return aTexto(hasta(aDiezmilesimas(ya) + aDiezmilesimas(estas)) - hasta(aDiezmilesimas(ya)));
}

/** Por cuánto se dice el precio de un insumo: el kilo, el litro o la pieza. */
export const POR_CUANTO: Record<Unidad, { readonly cantidad: Cantidad; readonly dice: string }> = {
  g: { cantidad: '1000', dice: 'el kilo' },
  ml: { cantidad: '1000', dice: 'el litro' },
  pieza: { cantidad: '1', dice: 'la pieza' },
};

/** Redondea a `decimales` (medio hacia arriba) y separa los miles con coma. */
function conComas(diezmilesimas: bigint, decimales: number): string {
  const paso = 10n ** BigInt(4 - decimales);
  const [entera = '0', decimal] = aTexto(((diezmilesimas + paso / 2n) / paso) * paso).split('.');
  const miles = entera.replace(/\B(?=(\d{3})+$)/g, ',');
  return decimal ? `${miles}.${decimal}` : miles;
}

/** «850 g», «1.5 kg», «12 L», «1 pieza». El negativo lleva su signo de verdad. */
export function enPalabras(cantidad: Cantidad, unidad: Unidad): string {
  const valor = aDiezmilesimas(cantidad);
  const signo = valor < 0n ? '−' : '';
  const n = valor < 0n ? -valor : valor;
  if (unidad === 'pieza') {
    const dice = conComas(n, 1);
    return `${signo}${dice} ${dice === '1' ? 'pieza' : 'piezas'}`;
  }
  const mil = 1000n * ESCALA_CANTIDAD;
  // 999.96 g ya se leen «1 kg», no «1,000 g».
  if (n + ESCALA_CANTIDAD / 2n >= mil) {
    return `${signo}${conComas(n / 1000n, n >= 10n * mil ? 1 : 2)} ${EN_GRANDE[unidad]}`;
  }
  return `${signo}${conComas(n, n < 10n * ESCALA_CANTIDAD ? 1 : 0)} ${unidad}`;
}
