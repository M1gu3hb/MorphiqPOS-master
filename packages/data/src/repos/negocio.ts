import type { Transaccion } from '../cliente.ts';
import type { DondeEsta } from './mapa.ts';

/** Cómo se llama el negocio, y dónde está cada sucursal. Lo del papel va en sus ajustes (`ajustes.ts`). */

export interface SenasDelNegocio {
  readonly nombre: string;
  readonly direccion: string | null;
  readonly telefono: string | null;
}

export function leerSenas(tx: Transaccion, { organizacionId, sucursalId }: DondeEsta): Promise<SenasDelNegocio> {
  return tx
    .selectFrom('sucursales as s')
    .innerJoin('organizaciones as o', 'o.id', 's.organizacion_id')
    .select(['o.nombre', 's.direccion', 's.telefono'])
    .where('s.organizacion_id', '=', organizacionId)
    .where('s.id', '=', sucursalId)
    .executeTakeFirstOrThrow();
}

export async function ponerNombre(tx: Transaccion, organizacionId: string, nombre: string): Promise<void> {
  await tx.updateTable('organizaciones').set({ nombre }).where('id', '=', organizacionId).execute();
}

export async function ponerSenas(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  senas: Partial<Pick<SenasDelNegocio, 'direccion' | 'telefono'>>,
): Promise<void> {
  if (Object.keys(senas).length === 0) return;
  await tx
    .updateTable('sucursales')
    .set(senas)
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', sucursalId)
    .execute();
}
