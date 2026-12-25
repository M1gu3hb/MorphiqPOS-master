import { CODIGOS_ERROR, ErrorDominio, type OpcionesElegidas } from '@morphiqpos/contracts';
import type { repoCarta, repoRenglones } from '@morphiqpos/data';
import { redondear } from '@morphiqpos/domain/dinero';

import { RECETA_COMPLETA, type QueLleva } from '../recetas/lo-que-cuesta.ts';
import { elegirOpciones, precioConOpciones } from './opciones.ts';

const EN_UN_KILO = 1000n;

const noVale = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.OPCION_NO_VALIDA, mensaje);

export interface QuePide {
  /** Sin decirla, la de siempre. */
  readonly medidaId: string | null;
  /** Se pidió cuando el platillo no tenía medidas: sigue siendo la receta completa. */
  readonly sinMedida?: boolean;
  /** Gramos o mililitros. */
  readonly peso: number | null;
  readonly cantidad: number;
  readonly opciones: readonly string[];
}

export interface Cotizado extends Pick<repoRenglones.ComoVa, 'medida' | 'peso'> {
  readonly elegidas: readonly OpcionesElegidas[];
  /** De una pieza, o de lo que pesó. */
  readonly precioCentavos: bigint;
  readonly lleva: Omit<QueLleva, 'llevar'>;
}

/** Lo que vale hoy lo que se pide: la medida o lo que pesó, y luego sus opciones. Lanza si falta algo o ya no está. */
export function cotizar(platillo: repoCarta.PlatilloDeCarta, pide: QuePide): Cotizado {
  const medida = pide.sinMedida ? null : medidaDe(platillo, pide.medidaId);
  const peso = pesoDe(platillo, pide);
  const base = medida === null ? platillo.precioCentavos : BigInt(medida.precioCentavos);
  const elegidas = elegirOpciones(platillo, pide.opciones);
  // Se redondea una sola vez.
  const precioCentavos = peso === null ? base : redondear(base * BigInt(peso.cuanto), EN_UN_KILO);
  return {
    medida: medida && { id: medida.id, nombre: medida.nombre },
    peso,
    elegidas,
    precioCentavos: precioConOpciones({ nombre: platillo.nombre, precioCentavos }, elegidas),
    lleva: { recetaPb: medida?.recetaPb ?? RECETA_COMPLETA, peso: peso?.cuanto ?? null },
  };
}

/** Dos pesadas no se juntan, aunque pesen igual. */
export function exigirUnaPesada(cantidad: number): void {
  if (cantidad !== 1) throw noVale('Cada pesada va en su renglón.');
}

function medidaDe({ nombre, medidas }: repoCarta.PlatilloDeCarta, medidaId: string | null) {
  if (medidaId === null) return medidas[0] ?? null;
  const medida = medidas.find((una) => una.id === medidaId);
  if (medida === undefined) throw noVale(`Esa medida de ${nombre} ya no está en la carta. Vuelve a elegirla.`);
  return medida;
}

function pesoDe(platillo: repoCarta.PlatilloDeCarta, { peso, cantidad }: QuePide): repoRenglones.ComoVa['peso'] {
  const { nombre, precioCentavos } = platillo;
  if (platillo.peso === null) {
    if (peso !== null) throw noVale(`${nombre} se vende por pieza, no por peso.`);
    return null;
  }
  const { unidad, minimo } = platillo.peso;
  if (peso === null) throw noVale(`${nombre} se vende por peso: falta decir cuánto pesó.`);
  if (peso < Number(minimo)) throw noVale(`De ${nombre} se venden ${minimo} ${unidad} o más.`);
  exigirUnaPesada(cantidad);
  return { cuanto: peso, unidad, precioCentavos };
}
