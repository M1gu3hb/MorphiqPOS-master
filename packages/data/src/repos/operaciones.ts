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
 * El costo al que vuelve un insumo cuando se deshace la operación que se lo cambió. Es el que había antes de ella, a
 * menos que ése lo haya puesto otra que se deshizo después: entonces, el de antes de aquélla, y así hacia atrás.
 */
export async function costoDeAntes(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
  insumoId: string,
): Promise<number | null> {
  const suyos = sql`cross join lateral jsonb_to_recordset(o.detalle -> 'costos') as x("insumoId" uuid, antes bigint, despues bigint)`;
  const { rows } = await sql<{ antes: string | null }>`
    with recursive c as (
      select o.id, o.created_at, x.antes, 0 as pasos
        from operaciones o ${suyos}
       where o.organizacion_id = ${organizacionId} and o.id = ${operacionId} and x."insumoId" = ${insumoId}
      union all
      select p.id, p.created_at, p.antes, c.pasos + 1
        from c
        cross join lateral (
          select o.id, o.created_at, x.antes, x.despues
            from operaciones o ${suyos}
           where o.organizacion_id = ${organizacionId} and o.tipo in ('compra', 'entrada', 'costo') and o.deshace_id is null
             and (o.created_at, o.id) < (c.created_at, c.id)
             and x."insumoId" = ${insumoId} and x.antes is distinct from x.despues
           order by o.created_at desc, o.id desc limit 1) p
       where p.despues is not distinct from c.antes
         and exists (select 1 from operaciones d where d.deshace_id = p.id and d.created_at >= c.created_at)
    )
    select antes::text as antes from c order by pasos desc limit 1
  `.execute(tx);
  const antes = rows[0]?.antes ?? null;
  return antes === null ? null : Number(antes);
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
