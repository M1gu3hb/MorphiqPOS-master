/**
 * Cómo se ve una unión de mesas. Sólo para dibujar: el servidor no la necesita.
 *
 *   · La forma depende de cómo quedaron: dos redondas lado a lado son una cápsula acostada; una
 *     arriba de otra, parada; dos cuadradas, un rectángulo; cuatro en dos por dos, un cuadrado.
 *   · El imán lo anima la vecina, no la mesa que va en el dedo: cuanto más cerca, más se inclina
 *     hacia ella. Al soltarla a `IMAN` o menos, se juntan (`atraer`).
 */
import { IMAN, distanciaEntre, type MesaEnPlano } from './union.ts';

export interface MesaConForma extends MesaEnPlano {
  readonly forma: string | null | undefined;
}

export type Figura = 'capsula-horizontal' | 'capsula-vertical' | 'rectangulo' | 'cuadrado';

export interface FormaDeLaUnion {
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
  /** El radio de las esquinas, en puntos del plano. */
  readonly radio: number;
  readonly figura: Figura;
}

/** Más alargado que esto ya es una cápsula o un rectángulo, no un cuadrado. */
const CASI_CUADRADO = 1.15;
const RADIO_DE_CUADRADA = 12;
const RADIO_DE_RECTANGULAR = 14;

/** La caja que cubre a todas, con el radio de su figura. `null` sin mesas. */
export function formaDeLaUnion(mesas: readonly MesaConForma[]): FormaDeLaUnion | null {
  if (mesas.length === 0) return null;
  const x = Math.min(...mesas.map((m) => m.x));
  const y = Math.min(...mesas.map((m) => m.y));
  const ancho = Math.max(...mesas.map((m) => m.x + m.ancho)) - x;
  const alto = Math.max(...mesas.map((m) => m.y + m.alto)) - y;
  const caja = { x, y, ancho, alto };
  const horizontal = ancho > alto * CASI_CUADRADO;
  const vertical = alto > ancho * CASI_CUADRADO;
  const redondas = mesas.every((m) => (m.forma ?? 'redonda') === 'redonda');
  if (redondas && horizontal) return { ...caja, radio: alto / 2, figura: 'capsula-horizontal' };
  if (redondas && vertical) return { ...caja, radio: ancho / 2, figura: 'capsula-vertical' };
  if (horizontal || vertical) return { ...caja, radio: RADIO_DE_RECTANGULAR, figura: 'rectangulo' };
  return { ...caja, radio: redondas ? Math.min(ancho, alto) / 4 : RADIO_DE_CUADRADA, figura: 'cuadrado' };
}

/** Desde aquí la vecina empieza a inclinarse: el doble del imán. */
export const DISTANCIA_DE_LLAMADO = IMAN * 2;
/** Lo más que se inclina la vecina, en puntos, y lo más que se estira, en proporción. */
export const INCLINACION_MAXIMA = 10;
export const ESTIRON_MAXIMO = 0.08;

export interface Llamado {
  /** La vecina que se inclina. */
  readonly id: string;
  /** Cuánto se mueve hacia la que va en el dedo, en puntos del plano. */
  readonly dx: number;
  readonly dy: number;
  /** Cuánto se estira (1 = nada). */
  readonly estiron: number;
  /** Soltada ahora, se juntarían. */
  readonly seFunden: boolean;
}

/** La vecina más cercana a la mesa que va en el dedo, y cuánto se inclina. `null` si está lejos. */
export function vecinaQueLlama(arrastrada: MesaEnPlano, otras: readonly MesaEnPlano[]): Llamado | null {
  const cercana = otras
    .filter((o) => o.id !== arrastrada.id)
    .map((o) => ({ o, d: distanciaEntre(arrastrada, o) }))
    .filter(({ d }) => d <= DISTANCIA_DE_LLAMADO)
    .sort((p, q) => p.d - q.d)[0];
  if (cercana === undefined) return null;
  const { o, d } = cercana;
  const fuerza = 1 - d / DISTANCIA_DE_LLAMADO;
  const hx = arrastrada.x + arrastrada.ancho / 2 - (o.x + o.ancho / 2);
  const hy = arrastrada.y + arrastrada.alto / 2 - (o.y + o.alto / 2);
  const largo = Math.hypot(hx, hy) || 1;
  return {
    id: o.id,
    dx: (hx / largo) * INCLINACION_MAXIMA * fuerza,
    dy: (hy / largo) * INCLINACION_MAXIMA * fuerza,
    estiron: 1 + ESTIRON_MAXIMO * fuerza,
    seFunden: d <= IMAN,
  };
}
