import type { Transaccion } from '../cliente.ts';
import type { DondeEsta } from './mapa.ts';

/** El mapa que una sucursal marcó como el de siempre. Se toca con el mapa apartado. */

export interface MapaMarcado {
  /** Sin revisar. */
  readonly mapa: unknown;
  readonly guardadoEn: Date;
}

export async function leerDeSiempre(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
): Promise<MapaMarcado | null> {
  const fila = await tx
    .selectFrom('mapas_de_siempre')
    .select(['mapa', 'guardado_en as guardadoEn'])
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .executeTakeFirst();
  return fila ?? null;
}

/** El que marca ahora le gana al que había. */
export async function marcarDeSiempre(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  { mapa, empleadoId, ahora }: { readonly mapa: unknown; readonly empleadoId: string; readonly ahora: Date },
): Promise<void> {
  const valores = { mapa: JSON.stringify(mapa), empleado_id: empleadoId, guardado_en: ahora };
  await tx
    .insertInto('mapas_de_siempre')
    .values({ ...valores, organizacion_id: organizacionId, sucursal_id: sucursalId })
    .onConflict((ya) => ya.column('sucursal_id').doUpdateSet(valores))
    .execute();
}
