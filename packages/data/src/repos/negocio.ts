import { sql, type Kysely } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Esquema } from '../esquema.ts';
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

/** Las mismas señas y sólo esas claves de sus ajustes, en una consulta: se hace en cada pulso. Nulo si esa sucursal no es suya. */
export async function leerConClaves(
  db: Kysely<Esquema>,
  { organizacionId, sucursalId }: DondeEsta,
  claves: readonly string[],
): Promise<(SenasDelNegocio & { readonly valores: unknown }) | null> {
  const { rows } = await sql<SenasDelNegocio & { valores: unknown }>`
    select o.nombre, s.direccion, s.telefono,
           (select jsonb_object_agg(k, c.valores -> k) from unnest(${claves}::text[]) k where c.valores ? k) as valores
      from sucursales s
      join organizaciones o on o.id = s.organizacion_id
      left join configuracion c on c.organizacion_id = o.id
     where s.organizacion_id = ${organizacionId} and s.id = ${sucursalId}
  `.execute(db);
  return rows[0] ?? null;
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
