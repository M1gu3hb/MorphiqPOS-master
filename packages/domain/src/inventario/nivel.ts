import { aDiezmilesimas } from '../dinero/escala.ts';
import { aTexto, type Cantidad } from './cantidad.ts';
import type { Insumo } from './receta.ts';

/** `poco`: no llega a la próxima compra. `nada`: cero o menos. `sin_cuenta`: no se le lleva existencia. */
export type Nivel = 'bien' | 'poco' | 'nada' | 'sin_cuenta';

export interface Ritmo {
  /** Lo que se va en un día normal. */
  readonly gastoDiario: Cantidad;
  /** Los días que faltan para que se vuelva a comprar. */
  readonly diasParaComprar: number;
}

type ConMinimo = Pick<Insumo, 'existencia' | 'minimo'>;

/** Lo que se gasta en esos días, con medio día de más por si la entrega se atrasa. */
const loQueSeVa = (r: Ritmo): bigint => (aDiezmilesimas(r.gastoDiario) * BigInt(Math.round(r.diasParaComprar * 2) + 1)) / 2n;

/** Lo que tiene que haber para llegar a la próxima compra. A mano, manda lo que se puso. */
export const minimoDe = (i: Pick<Insumo, 'minimo'>, r: Ritmo): Cantidad => i.minimo ?? aTexto(loQueSeVa(r));

export function nivelDe(i: ConMinimo, r: Ritmo): Nivel {
  if (i.existencia === null) return 'sin_cuenta';
  const hay = aDiezmilesimas(i.existencia);
  if (hay <= 0n) return 'nada';
  return hay < aDiezmilesimas(minimoDe(i, r)) ? 'poco' : 'bien';
}

/** Días completos. `null`: no lleva cuenta, o todavía no se sabe cuánto se gasta. */
export function diasQueAlcanza(i: ConMinimo, r: Ritmo): number | null {
  const gasto = aDiezmilesimas(r.gastoDiario);
  if (i.existencia === null || gasto <= 0n) return null;
  const dias = aDiezmilesimas(i.existencia) / gasto;
  return dias > 0n ? Number(dias) : 0;
}

/** Cuántas presentaciones enteras comprar para llegar a la compra de después. Cero: alcanza. */
export function cuantasComprar(i: ConMinimo, r: Ritmo, trae: Cantidad): number {
  const [hay, una] = [aDiezmilesimas(i.existencia ?? '0'), aDiezmilesimas(trae)];
  const aMano = i.minimo === null ? 0n : aDiezmilesimas(i.minimo);
  const quiere = loQueSeVa(r) > aMano ? loQueSeVa(r) : aMano;
  const falta = quiere - hay;
  return falta <= 0n || una <= 0n ? 0 : Number((falta + una - 1n) / una);
}
