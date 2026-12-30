import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Lo que gasta del almacén cada renglón de una cuenta. Se escribe con la cuenta apartada. */

export interface GastoDeInsumo {
  readonly insumoId: string;
  /** En la unidad del insumo. */
  readonly cantidad: string;
}

export interface MedidaDePlatillo {
  readonly id: string;
  readonly productoId: string;
  /** Cuánto de la receta lleva, en puntos base. */
  readonly recetaPb: number;
  readonly activa: boolean;
}

/** Las medidas de unos platillos, en su orden, y lo que cada opción gasta o deja de gastar. También las que ya se quitaron. */
export async function loQueGastan(
  tx: Transaccion,
  organizacionId: string,
  { productoIds, opcionIds }: { readonly productoIds: readonly string[]; readonly opcionIds: readonly string[] },
): Promise<{
  readonly medidas: readonly MedidaDePlatillo[];
  readonly opciones: ReadonlyMap<string, readonly GastoDeInsumo[]>;
}> {
  const medidas =
    productoIds.length === 0
      ? []
      : await tx
          .selectFrom('producto_medidas')
          .select(['id', 'producto_id as productoId', 'receta_pb as recetaPb', 'activa'])
          .where('organizacion_id', '=', organizacionId)
          .where('producto_id', 'in', [...productoIds])
          .orderBy('orden')
          .orderBy('created_at')
          .execute();
  const { rows } = await sql<{ opcionId: string; gasta: readonly GastoDeInsumo[] }>`
    select opcion_id as "opcionId",
           jsonb_agg(jsonb_build_object('insumoId', insumo_id, 'cantidad', trim_scale(cantidad)::text)) as gasta
      from opcion_gasta
     where organizacion_id = ${organizacionId} and opcion_id = any(${opcionIds as string[]}::uuid[])
     group by opcion_id
  `.execute(tx);
  return {
    medidas,
    opciones: new Map(rows.map((una) => [una.opcionId, una.gasta])),
  };
}

/** Lo que gastó una pieza de cada renglón al mandarse. */
export async function anotarGasto(
  tx: Transaccion,
  organizacionId: string,
  gastos: readonly { readonly renglonId: string; readonly gasta: readonly GastoDeInsumo[] }[],
): Promise<void> {
  await sql`
    update orden_lineas l set gasto = n.gasta
      from jsonb_to_recordset(${JSON.stringify(gastos)}::jsonb) as n("renglonId" uuid, gasta jsonb)
     where l.id = n."renglonId" and l.organizacion_id = ${organizacionId}
  `.execute(tx);
}

/** Lo que gastó una pieza de un renglón, y si ya volvió. Si un insumo se unió a otro, el que se quedó. */
export async function leerGasto(
  tx: Transaccion,
  organizacionId: string,
  renglonId: string,
): Promise<{ readonly gasta: readonly GastoDeInsumo[]; readonly regresado: boolean }> {
  const { rows } = await sql<{ gasta: readonly GastoDeInsumo[]; regresado: boolean }>`
    with recursive suyo as (
      select g."insumoId" as id, g.cantidad, l.gasto_regresado
        from orden_lineas l, jsonb_to_recordset(l.gasto) as g("insumoId" uuid, cantidad text)
       where l.id = ${renglonId} and l.organizacion_id = ${organizacionId}
    ), va as (
      select i.id as era, i.id, i.unido_a from insumos i where i.id in (select id from suyo)
      union
      select va.era, i.id, i.unido_a from va join insumos i on i.id = va.unido_a
    )
    select coalesce(jsonb_agg(jsonb_build_object('insumoId', va.id, 'cantidad', s.cantidad) order by va.id), '[]') as gasta,
           coalesce(bool_or(s.gasto_regresado), false) as regresado
      from suyo s join va on va.era = s.id and va.unido_a is null
  `.execute(tx);
  return rows[0] ?? { gasta: [], regresado: false };
}

export interface GastoVendido extends GastoDeInsumo {
  readonly renglonId: string;
  /** Al que salió. Cero: no se sabía. */
  readonly costo: number;
}

/**
 * Lo que gastó una pieza de unos renglones y a qué costo salió del almacén. Si un insumo se unió a otro, el que se
 * quedó. El renglón que se partió al cancelar no tiene su propia salida: vale la de su cuenta, y si esa cuenta se juntó
 * con otra, no se sabe.
 */
export async function gastoConCosto(
  tx: Transaccion,
  organizacionId: string,
  renglonIds: readonly string[],
): Promise<readonly GastoVendido[]> {
  const { rows } = await sql<GastoVendido>`
    with recursive suyo as (
      select l.id as renglon_id, l.orden_id, g."insumoId" as id, g.cantidad
        from orden_lineas l, jsonb_to_recordset(l.gasto) as g("insumoId" uuid, cantidad text)
       where l.organizacion_id = ${organizacionId} and l.id = any(${renglonIds as string[]}::uuid[]) and not l.gasto_regresado
    ), va as (
      select i.id as era, i.id, i.unido_a from insumos i where i.id in (select id from suyo)
      union
      select va.era, i.id, i.unido_a from va join insumos i on i.id = va.unido_a
    )
    select s.renglon_id as "renglonId", va.id as "insumoId", s.cantidad, coalesce(salio.costo, 0) as costo
      from suyo s
      join va on va.era = s.id and va.unido_a is null
      left join lateral (
        select m.costo_exacto_dmc::float8 as costo from movimientos_stock m
         where m.organizacion_id = ${organizacionId} and m.insumo_id = s.id and m.tipo = 'salida_venta'
           and (m.renglon_id = s.renglon_id or (m.referencia_tipo = 'orden' and m.referencia_id = s.orden_id))
         order by m.renglon_id is not distinct from s.renglon_id desc, m.created_at desc
         limit 1
      ) salio on true
     order by s.renglon_id, va.id
  `.execute(tx);
  return rows;
}

export async function marcarRegresado(
  tx: Transaccion,
  organizacionId: string,
  renglonId: string,
  regresado: boolean,
): Promise<void> {
  await tx
    .updateTable('orden_lineas')
    .set({ gasto_regresado: regresado })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', renglonId)
    .execute();
}
