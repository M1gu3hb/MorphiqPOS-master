import { ESCALA_CANTIDAD, aDiezmilesimas } from '../dinero/escala.ts';
import { PUNTOS_BASE_100, redondear } from '../dinero/redondeo.ts';
import type { Centavos } from '../dinero/centavos.ts';
import { aTexto, type Cantidad, type Unidad } from './cantidad.ts';
import type { CostoExacto } from './costo.ts';

export interface Insumo {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: Unidad;
  /** Puede ser negativa: se vendió más de lo que decía haber. `null`: no se le lleva cuenta (la sal, el agua). */
  readonly existencia: Cantidad | null;
  readonly costo: CostoExacto | null;
  /** Puesto a mano. `null`: sale de lo que se gasta. */
  readonly minimo: Cantidad | null;
}

export interface Renglon {
  readonly de: 'insumo' | 'preparacion';
  readonly id: string;
  /** Lo que llega al plato. */
  readonly cantidad: Cantidad;
  /** Lo que se pierde al limpiar, en puntos base: 2000 es 20 %. */
  readonly mermaPb: number;
  /** El empaque sólo se gasta si el pedido se va. */
  readonly cuando: 'siempre' | 'aqui' | 'llevar';
}

/** Una salsa, una masa: se prepara una vez y va en muchos platillos. No lleva existencia; al vender se gastan sus insumos. */
export interface Preparacion {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: Unidad;
  /** Cuánto sale de una tanda. */
  readonly rinde: Cantidad;
  readonly renglones: readonly Renglon[];
}

export interface Libro {
  readonly insumos: readonly Insumo[];
  readonly recetas: Readonly<Record<string, readonly Renglon[]>>;
  readonly preparaciones: readonly Preparacion[];
}

export interface Alcance {
  readonly platillos: number;
  /** El insumo que se acaba primero. */
  readonly primero: string;
}

type Canal = 'aqui' | 'llevar';
/** Una fracción: los tercios no se redondean en cada paso, sólo al final. */
type Fraccion = readonly [bigint, bigint];
type Suma = Map<string, Fraccion>;

const UNO: Fraccion = [1n, 1n];
/** Cuántas preparaciones van una dentro de otra. `daLaVuelta` y `cabeDentro` cuidan al guardar que no se pase. */
const HONDO = 8;

const mcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : mcd(b, a % b));
function mas([a, b]: Fraccion, [c, d]: Fraccion): Fraccion {
  const [n, m] = [a * d + c * b, b * d];
  const k = mcd(n < 0n ? -n : n, m) || 1n;
  return [n / k, m / k];
}

/** Lo que sale del almacén para que llegue eso al plato, por `veces`. */
const sale = (r: Renglon, [n, d]: Fraccion): Fraccion => [
  aDiezmilesimas(r.cantidad) * BigInt(PUNTOS_BASE_100) * n,
  BigInt(PUNTOS_BASE_100 - r.mermaPb) * d,
];

function junta(l: Libro, renglones: readonly Renglon[], veces: Fraccion, canal: Canal, suma: Suma, hondo: number): Suma {
  for (const r of renglones) {
    if (r.cuando !== 'siempre' && r.cuando !== canal) continue;
    const gasta = sale(r, veces);
    if (r.de === 'insumo') {
      suma.set(r.id, mas(suma.get(r.id) ?? [0n, 1n], gasta));
      continue;
    }
    const p = l.preparaciones.find((x) => x.id === r.id);
    const rinde = p ? aDiezmilesimas(p.rinde) : 0n;
    if (p && rinde > 0n && hondo < HONDO) {
      junta(l, p.renglones, [gasta[0], gasta[1] * rinde], canal, suma, hondo + 1);
    }
  }
  return suma;
}

const enTexto = (suma: Suma): ReadonlyMap<string, Cantidad> =>
  new Map([...suma].map(([id, [n, d]]) => [id, aTexto(redondear(n, d))]));

/** Cuánto de cada insumo gasta un platillo, con sus preparaciones abiertas. Es lo que se descuenta al mandarlo a cocina. */
export const gastaDe = (l: Libro, platillo: string, canal: Canal = 'aqui'): ReadonlyMap<string, Cantidad> =>
  enTexto(junta(l, l.recetas[platillo] ?? [], UNO, canal, new Map(), 0));

/** Cómo se pidió. */
export interface ComoSePide {
  readonly canal: Canal;
  /** De su medida: 10000 es la receta completa. */
  readonly recetaPb: number;
  /** Gramos o mililitros. Nulo: por pieza. Por peso, la receta es de un kilo o un litro. */
  readonly peso: number | null;
  /** Lo que sus opciones ponen o, negativo, quitan. No cambia con la medida ni con el peso. */
  readonly opciones: readonly { readonly insumoId: string; readonly cantidad: Cantidad }[];
}
const EN_UN_KILO = 1000;

/** La comida sigue su medida y su peso. El empaque va entero: media orden también se lleva una caja. */
function deUno(l: Libro, platillo: string, { canal, recetaPb, peso }: Omit<ComoSePide, 'opciones'>): Suma {
  const parte: Fraccion = [BigInt(recetaPb) * BigInt(peso ?? EN_UN_KILO), BigInt(PUNTOS_BASE_100 * EN_UN_KILO)];
  const receta = l.recetas[platillo] ?? [];
  const comida = junta(l, receta.filter((r) => r.cuando !== 'llevar'), parte, canal, new Map(), 0);
  return junta(l, receta.filter((r) => r.cuando === 'llevar'), UNO, canal, comida, 0);
}

/** Lo que gasta una pieza tal como se pidió. Quitarle algo no devuelve más de lo que llevaba. */
export function gastaUno(
  l: Libro,
  platillo: string,
  { opciones, ...como }: ComoSePide,
): ReadonlyMap<string, Cantidad> {
  const suma = deUno(l, platillo, como);
  for (const { insumoId, cantidad } of opciones) {
    suma.set(insumoId, mas(suma.get(insumoId) ?? [0n, 1n], [aDiezmilesimas(cantidad), 1n]));
  }
  return new Map([...enTexto(suma)].filter(([, sale]) => aDiezmilesimas(sale) > 0n));
}

const deTanda = (l: Libro, id: string): Suma =>
  junta(l, l.preparaciones.find((p) => p.id === id)?.renglones ?? [], UNO, 'aqui', new Map(), 0);
export const gastaPreparacion = (l: Libro, id: string): ReadonlyMap<string, Cantidad> => enTexto(deTanda(l, id));

/** Un solo redondeo, al final. `null` si a alguno le falta costo: a medias parecería barato. */
function cuesta(l: Libro, suma: Suma): Centavos | null {
  let total: Fraccion = [0n, 1n];
  for (const [id, [n, d]] of suma) {
    const costo = l.insumos.find((i) => i.id === id)?.costo ?? null;
    if (costo === null) return null;
    total = mas(total, [n * BigInt(costo), d]);
  }
  return redondear(total[0], total[1] * ESCALA_CANTIDAD * ESCALA_CANTIDAD);
}

/** `null`: sin receta, o a alguno de sus insumos le falta costo. */
export const costoDe = (l: Libro, platillo: string, canal: Canal = 'aqui'): Centavos | null =>
  l.recetas[platillo]?.length ? cuesta(l, junta(l, l.recetas[platillo], UNO, canal, new Map(), 0)) : null;
/** El de una pieza tal como se pidió, sin contar lo que pongan o quiten sus opciones. */
export const costoDeUno = (l: Libro, platillo: string, como: Omit<ComoSePide, 'opciones'>): Centavos | null =>
  l.recetas[platillo]?.length ? cuesta(l, deUno(l, platillo, como)) : null;
export const costoDeRenglon = (l: Libro, r: Renglon): Centavos | null =>
  cuesta(l, junta(l, [{ ...r, cuando: 'siempre' }], UNO, 'aqui', new Map(), 0));
export const costoDePreparacion = (l: Libro, id: string): Centavos | null => cuesta(l, deTanda(l, id));

export const sinCosto = (l: Libro, platillo: string): readonly string[] =>
  [...gastaDe(l, platillo).keys()].filter((id) => (l.insumos.find((i) => i.id === id)?.costo ?? null) === null);

/** Para cuántos alcanza y qué se acaba primero. `null`: sin receta, o nada de lo suyo lleva cuenta. */
export function alcanzaPara(l: Libro, platillo: string): Alcance | null {
  let menor: Alcance | null = null;
  for (const [id, gasta] of gastaDe(l, platillo)) {
    const hay = l.insumos.find((i) => i.id === id)?.existencia ?? null;
    const una = aDiezmilesimas(gasta);
    if (hay === null || una <= 0n) continue;
    const cabe = aDiezmilesimas(hay) / una;
    const platillos = cabe > 0n ? Number(cabe) : 0;
    if (!menor || platillos < menor.platillos) menor = { platillos, primero: id };
  }
  return menor;
}

/** ¿Meter `esta` dentro de `en` cerraría un círculo? */
export function daLaVuelta(l: Libro, en: string, esta: string, hondo = 0): boolean {
  if (en === esta || hondo > HONDO) return true;
  return (l.preparaciones.find((p) => p.id === esta)?.renglones ?? []).some(
    (r) => r.de === 'preparacion' && daLaVuelta(l, en, r.id, hondo + 1),
  );
}

/** Cuántas van en fila desde ésta, contándola. */
const enFila = (id: string, siguen: (id: string) => readonly string[], van = 1): number =>
  van > HONDO ? van : Math.max(van, ...siguen(id).map((otra) => enFila(otra, siguen, van + 1)));

/** ¿Cabe `esta` dentro de `en`? Más hondo ya no se cuenta lo que gasta, y costaría cero sin decirlo. */
export function cabeDentro(l: Libro, en: string, esta: string): boolean {
  const lleva = (p: Preparacion) => p.renglones.filter((r) => r.de === 'preparacion').map((r) => r.id);
  const suyas = (id: string) => l.preparaciones.filter((p) => p.id === id).flatMap(lleva);
  const laLlevan = (id: string) => l.preparaciones.filter((p) => lleva(p).includes(id)).map((p) => p.id);
  return enFila(en, laLlevan) + enFila(esta, suyas) <= HONDO;
}

/** Los platillos que lo usan, directo o dentro de una preparación. */
export const losQueUsan = (l: Libro, insumo: string): readonly string[] =>
  Object.keys(l.recetas).filter((p) => gastaDe(l, p).has(insumo) || gastaDe(l, p, 'llevar').has(insumo));
