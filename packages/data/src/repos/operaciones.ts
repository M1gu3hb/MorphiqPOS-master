import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/**
 * Las operaciones: cada compra, conteo o merma, completa. No se cambian ni se borran: deshacer una es otra que
 * apunta a ella.
 */

export type TipoDeOperacion =
  | 'compra'
  | 'gasto'
  | 'pago'
  | 'conteo'
  | 'merma'
  | 'consumo'
  | 'entrada'
  | 'union'
  | 'costo'
  | 'precios'
  | 'devolucion'
  | 'correccion';

export interface OperacionNueva {
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly tipo: TipoDeOperacion;
  readonly empleadoId: string;
  readonly autorizaId: string | null;
  /** Cuándo pasó, que puede ser antes de que llegara. */
  readonly hechaEn: Date;
  readonly ahora: Date;
  readonly motivo?: string | null;
  readonly nota?: string | null;
  /** Lo que hace falta para deshacer lo que no es un movimiento. */
  readonly detalle?: Readonly<Record<string, unknown>>;
  readonly deshaceId?: string;
  /** De cuál venta es. */
  readonly cuentaId?: string;
}

export interface Operacion {
  readonly id: string;
  readonly sucursalId: string;
  readonly tipo: TipoDeOperacion;
  readonly empleadoId: string;
  readonly hechaEn: Date;
  /** Cuándo llegó al servidor. */
  readonly llegoEn: Date;
  readonly motivo: string | null;
  readonly detalle: unknown;
  /** De cuál venta es, si es de una. */
  readonly cuentaId: string | null;
  /** Es la que deshace a otra. */
  readonly deshaceId: string | null;
  readonly deshecha: boolean;
}

export async function anotarOperacion(tx: Transaccion, nueva: OperacionNueva): Promise<string> {
  const { id } = await tx
    .insertInto('operaciones')
    .values({
      organizacion_id: nueva.organizacionId,
      sucursal_id: nueva.sucursalId,
      tipo: nueva.tipo,
      empleado_id: nueva.empleadoId,
      autoriza_id: nueva.autorizaId,
      hecha_en: nueva.hechaEn,
      created_at: nueva.ahora,
      motivo: nueva.motivo ?? null,
      nota: nueva.nota ?? null,
      detalle: JSON.stringify(nueva.detalle ?? {}),
      deshace_id: nueva.deshaceId ?? null,
      orden_id: nueva.cuentaId ?? null,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/**
 * Una operación, apartada: dos personas no la deshacen a la vez. Se aparta por su id y no con `for update`, que pide
 * permiso para cambiarla: la app sólo puede agregarlas y leerlas.
 */
export async function apartarOperacion(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<Operacion | undefined> {
  await sql`
    select pg_advisory_xact_lock(hashtext('morphiqpos.inventario.operacion'), hashtext(${operacionId}::uuid::text))
  `.execute(tx);
  const { rows } = await sql<Operacion>`
    select o.id, o.sucursal_id as "sucursalId", o.tipo, o.empleado_id as "empleadoId",
           o.hecha_en as "hechaEn", o.created_at as "llegoEn", o.motivo, o.detalle,
           o.orden_id as "cuentaId", o.deshace_id as "deshaceId",
           exists (select 1 from operaciones d where d.deshace_id = o.id) as deshecha
      from operaciones o
     where o.organizacion_id = ${organizacionId} and o.id = ${operacionId}
  `.execute(tx);
  return rows[0];
}
