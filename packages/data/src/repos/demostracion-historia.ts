import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Ventas de días que ya pasaron, escritas de una vez por juegos de renglones y ya terminadas. Sólo en la demostración. */

/** En el orden en que se escriben: cada una sólo apunta a las de antes. */
export const TABLAS_DE_LA_HISTORIA = [
  'ordenes',
  'orden_lineas',
  'orden_linea_modificadores',
  'comandas',
  'comanda_items',
  'pagos',
  'movimientos_cuenta',
] as const;
export type TablaDeLaHistoria = (typeof TABLAS_DE_LA_HISTORIA)[number];
/** Las que llevan la cuenta de cuáles son del modo automático. Va después de todas. */
export const TABLA_DE_LAS_SUYAS = 'demostracion_cuentas';

/** Un renglón por columnas. El dinero va como número entero, que cabe de sobra. */
export type FilaDeLaHistoria = Readonly<Record<string, unknown>>;

/** Todas las filas de una tabla traen las mismas columnas. */
export async function escribirFilas(
  tx: Transaccion,
  tabla: TablaDeLaHistoria | typeof TABLA_DE_LAS_SUYAS,
  filas: readonly FilaDeLaHistoria[],
): Promise<void> {
  const [primera] = filas;
  if (primera === undefined) return;
  const columnas = sql.join(Object.keys(primera).map((columna) => sql.ref(columna)));
  await sql`
    insert into ${sql.table(tabla)} (${columnas})
    select ${columnas} from jsonb_populate_recordset(null::${sql.table(tabla)}, ${JSON.stringify(filas)}::jsonb)
  `.execute(tx);
}

/** Aparta varios folios seguidos. Devuelve el primero. */
export async function tomarFolios(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  serie: string,
  cuantos: number,
): Promise<bigint> {
  const { rows } = await sql<{ primero: bigint }>`
    insert into folios as f (organizacion_id, sucursal_id, serie, siguiente)
    values (${organizacionId}, ${sucursalId}, ${serie}, ${cuantos}::bigint + 1)
    on conflict (organizacion_id, sucursal_id, serie) do update set siguiente = f.siguiente + ${cuantos}::bigint
    returning f.siguiente - ${cuantos}::bigint as primero
  `.execute(tx);
  const primero = rows[0]?.primero;
  if (primero === undefined) throw new Error(`No se pudieron tomar folios de la serie ${serie}.`);
  return primero;
}

export interface MesaConGente {
  readonly mesaId: string;
  readonly llegaron: Date;
  /** Nulo: ahí siguen. */
  readonly seFueron: Date | null;
}

/** Quién estuvo en cada mesa en ese rato. */
export async function mesasConGente(tx: Transaccion, organizacionId: string, desde: Date, hasta: Date): Promise<readonly MesaConGente[]> {
  const { rows } = await sql<MesaConGente>`
    select mesa_id as "mesaId", created_at as llegaron, cerrada_en as "seFueron" from ordenes
     where organizacion_id = ${organizacionId} and mesa_id is not null and created_at < ${hasta} and (cerrada_en is null or cerrada_en > ${desde})
  `.execute(tx);
  return rows;
}
