import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { DondeEsta } from './mapa.ts';

/** Las secciones que una sucursal cerró. Se tocan con el mapa apartado; para verlas, `salon.ts` y `sala.ts`. */

interface QueSeccion extends DondeEsta {
  readonly zonaId: string;
  readonly empleadoId: string;
  readonly ahora: Date;
}

/** Contesta si cambió algo: la que ya estaba cerrada se queda con quien la cerró. */
export async function cerrar(
  tx: Transaccion,
  { organizacionId, sucursalId, zonaId, empleadoId, ahora }: QueSeccion,
): Promise<boolean> {
  const { rows } = await sql`
    insert into secciones_cerradas (organizacion_id, sucursal_id, zona_id, empleado_id, desde)
    values (${organizacionId}, ${sucursalId}, ${zonaId}, ${empleadoId}, ${ahora})
    on conflict (zona_id, sucursal_id) where hasta is null do nothing returning id
  `.execute(tx);
  return rows.length > 0;
}

export async function abrir(
  tx: Transaccion,
  { organizacionId, sucursalId, zonaId, empleadoId, ahora }: QueSeccion,
): Promise<boolean> {
  const { numUpdatedRows } = await tx
    .updateTable('secciones_cerradas')
    .set({ hasta: ahora, empleado_abre_id: empleadoId })
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('zona_id', '=', zonaId)
    .where('hasta', 'is', null)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
}
