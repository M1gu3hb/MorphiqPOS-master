import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoSala, type repoMapa, type Transaccion } from '@morphiqpos/data';
import { seQuedaConLaMesa } from '@morphiqpos/domain';

import type { Contexto, EnServicio } from './apartar.ts';
import { DEL_PISO } from './roles.ts';

/** Quién atiende cada mesa de fijo. Se pone al editar el mapa. Quien ya no trabaja aquí deja de contar, sin tener que quitarlo. */

/** De ésos, los que sí pueden atender mesas en esta sucursal. */
export async function losQueAtienden(
  tx: Transaccion,
  { organizacionId, sucursalId }: repoMapa.DondeEsta,
  ids: readonly (string | null | undefined)[],
): Promise<ReadonlySet<string>> {
  if (ids.every((uno) => uno == null)) return new Set();
  const equipo = await repoSala.equipoDelPiso(tx, organizacionId, sucursalId, DEL_PISO);
  return new Set(equipo.map(({ id }) => id).filter((uno) => ids.includes(uno)));
}

export async function exigirQueAtiendan(
  tx: Transaccion,
  donde: repoMapa.DondeEsta,
  ids: readonly (string | null | undefined)[],
): Promise<void> {
  const sirven = await losQueAtienden(tx, donde, ids);
  if (ids.every((uno) => uno == null || sirven.has(uno))) return;
  throw new ErrorDominio(CODIGOS_ERROR.ACCESO_NO_ENCONTRADO, 'Esa persona no puede atender mesas aquí.');
}

/**
 * A nombre de quién se abre cuando nadie lo dice. La que abre un mesero es suya; la que abre la caja o la gerencia, de quien la
 * tiene de fijo: la de la principal y, si no tiene, la de otra del grupo. Si nadie la tiene de fijo es de quien la abrió, salvo que
 * la abra `dePaso`: entonces no es de nadie.
 */
export async function aNombreDeQuien(
  ctx: Contexto,
  principal: repoSala.MesaApartada,
  grupo: readonly repoSala.MesaApartada[],
  dePaso: boolean,
): Promise<string | null> {
  const { empleoId, rol } = ctx.ambito;
  if (seQuedaConLaMesa(rol)) return empleoId;
  return (await quienLaTieneDeFijo(ctx, principal, grupo)) ?? (dePaso ? null : empleoId);
}

/** Nulo si no es de nadie, o si esa persona ya no atiende aquí. */
export async function quienLaTieneDeFijo(
  { tx, ambito: { organizacionId } }: EnServicio,
  principal: repoSala.MesaApartada,
  grupo: readonly repoSala.MesaApartada[],
): Promise<string | null> {
  const deFijo = [principal, ...grupo].map((mesa) => mesa.deFijoId);
  const sirven = await losQueAtienden(tx, { organizacionId, sucursalId: principal.sucursalId }, deFijo);
  return deFijo.find((uno) => uno !== null && sirven.has(uno)) ?? null;
}
