import type { OpcionesDelPortal, OpcionesElegidas } from '@morphiqpos/contracts';
import type { repoCarta, repoPortalCarta } from '@morphiqpos/data';

/**
 * La medida, en el teléfono, es un grupo más: se elige una y su precio va en la diferencia. Así la carta, el precio y lo que ve
 * el mesero la llevan sin saber que existe. Al entrar a la comanda vuelve a ser la medida del renglón.
 */
const MEDIDA = 'medida';

/** Con dos medidas o más, el platillo cuesta lo de la más barata y cada una dice cuánto más. */
export function conSusMedidas(platillo: repoPortalCarta.PlatilloDelMenu): repoPortalCarta.PlatilloDelMenu {
  const { medidas, grupos } = platillo;
  if (medidas.length < 2) return platillo;
  const base = Math.min(...medidas.map(({ precioCentavos }) => precioCentavos));
  const opciones = medidas.map(({ id, nombre, precioCentavos }) => ({
    id,
    nombre,
    precioCentavos: precioCentavos - base,
  }));
  return {
    ...platillo,
    precioCentavos: BigInt(base),
    grupos: [
      { id: MEDIDA, nombre: 'Medida', tipo: 'unica', obligatorio: true, minimo: null, maximo: null, opciones },
      ...grupos,
    ],
  };
}

/** La de un renglón que ya está en la comanda, dicha como la eligió el teléfono. */
export const conMedida = (id: string | null): OpcionesDelPortal => (id === null ? {} : { [MEDIDA]: [id] });

export interface ConSuMedida {
  readonly medida: { readonly id: string | null; readonly nombre: string } | null;
  /** Lo demás que se eligió. */
  readonly elegidas: readonly OpcionesElegidas[];
  readonly recetaPb: number | null;
}

/** Aparta la medida de lo que se eligió. La que se quitó de la carta mientras esperaba se queda con su nombre. */
export function apartarMedida(
  medidas: readonly repoCarta.MedidaGuardada[],
  todo: readonly OpcionesElegidas[],
): ConSuMedida {
  const elegidas = todo.filter(({ grupoId }) => grupoId !== MEDIDA);
  const suya = todo.find(({ grupoId }) => grupoId === MEDIDA)?.opciones[0];
  const medida = suya === undefined ? medidas[0] : medidas.find(({ id }) => id === suya.id);
  if (medida !== undefined) {
    return { medida: { id: medida.id, nombre: medida.nombre }, elegidas, recetaPb: medida.recetaPb };
  }
  return { medida: suya === undefined ? null : { id: null, nombre: suya.nombre }, elegidas, recetaPb: null };
}
