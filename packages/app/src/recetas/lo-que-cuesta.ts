import { repoRecetas } from '@morphiqpos/data';
import { redondear } from '@morphiqpos/domain/dinero';
import { costoDeUno } from '@morphiqpos/domain/inventario';

import { leerLibro } from '../inventario/libro.ts';
import type { EnServicio } from '../mesas/apartar.ts';

/** Lo que cuesta hacer uno: qué parte de la receta lleva y si se empaca. El empaque va entero. */
export interface QueLleva {
  /** De su medida: la receta completa, o cuánto de ella, en puntos base. */
  readonly recetaPb: number;
  /** Gramos o mililitros. Nulo: por pieza. Por peso, la receta es de un kilo o un litro. */
  readonly peso: number | null;
  readonly llevar: boolean;
}
interface Platillo {
  readonly id: string;
  /** El que tiene en la carta. */
  readonly costoCentavos: bigint;
}

export const RECETA_COMPLETA = 10_000;
const EN_UN_KILO = 1000n;

/**
 * Lo que cuestan hoy unos platillos, con su receta. Se queda en el renglón: si mañana sube el queso, lo vendido no
 * cambia. Sin receta, o si a un insumo le falta costo, vale el de la carta; cero es que no se sabe.
 */
export async function leerCostos(
  { tx, ambito }: EnServicio,
  sucursalId: string,
  productoIds: readonly string[],
): Promise<(platillo: Platillo, lleva: QueLleva) => bigint> {
  const { organizacionId } = ambito;
  const ids = [...new Set(productoIds)];
  const conReceta = ids.length > 0 && (await repoRecetas.leerRecetas(tx, organizacionId, ids)).size > 0;
  const libro = conReceta ? (await leerLibro(tx, organizacionId, sucursalId, ids)).libro : null;
  return ({ id, costoCentavos }, { recetaPb, peso, llevar }) => {
    const deSuReceta = libro && costoDeUno(libro, id, { canal: llevar ? 'llevar' : 'aqui', recetaPb, peso });
    if (deSuReceta !== null) return deSuReceta;
    const partes = BigInt(recetaPb) * (peso === null ? EN_UN_KILO : BigInt(peso));
    return redondear(costoCentavos * partes, BigInt(RECETA_COMPLETA) * EN_UN_KILO);
  };
}
