import { esErrorDominio, type OpcionesDelPortal, type OpcionesElegidas } from '@morphiqpos/contracts';
import { repoPortalCarta } from '@morphiqpos/data';
import { opcionesDelTelefono } from '@morphiqpos/domain/portal';

import type { Ajustes } from '../ajustes.ts';
import { elegirOpciones, precioConOpciones } from '../orden/opciones.ts';
import type { EnElPortal } from './correr.ts';
import { conSusMedidas } from './medida.ts';

/** El precio sale siempre de la carta. Uno que venga del teléfono ni se lee. */

export type PlatilloDelMenu = repoPortalCarta.PlatilloDelMenu;

export async function leerDelMenu(
  { tx, ambito, ahora }: EnElPortal,
  { aspecto }: Pick<Ajustes, 'aspecto'>,
  ids: readonly string[],
): Promise<ReadonlyMap<string, PlatilloDelMenu>> {
  if (ids.length === 0) return new Map();
  const { fuera } = aspecto.guardado.cambios;
  const menu = await repoPortalCarta.leerMenu(tx, ambito.organizacionId, ahora, fuera, [
    ...new Set(ids),
  ]);
  return new Map(menu.map((platillo) => [platillo.id, conSusMedidas(platillo)]));
}

/** De cada grupo, los ids de lo elegido. */
export const comoOpciones = (elegidas: readonly OpcionesElegidas[]): OpcionesDelPortal =>
  Object.fromEntries(elegidas.map(({ grupoId, opciones }) => [grupoId, opciones.map(({ id }) => id)]));

export interface Cotizado {
  readonly elegidas: readonly OpcionesElegidas[];
  /** Una pieza, con lo que se le puso. */
  readonly precioCentavos: bigint;
}

/** Lo elegido con lo que hoy ofrece ese platillo. Nulo si hoy no se puede pedir así. */
export function cotizar(
  platillo: PlatilloDelMenu | undefined,
  opciones: OpcionesDelPortal,
): Cotizado | null {
  if (platillo === undefined || platillo.agotado) return null;
  try {
    const elegidas = elegirOpciones(platillo, opcionesDelTelefono(platillo.grupos, opciones));
    return { elegidas, precioCentavos: precioConOpciones(platillo, elegidas) };
  } catch (error) {
    // La carta quedó mal puesta: que ese platillo no detenga lo de los demás.
    if (esErrorDominio(error)) return null;
    throw error;
  }
}
