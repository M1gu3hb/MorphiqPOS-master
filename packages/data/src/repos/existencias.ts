import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/**
 * El único lugar que mueve existencia. La suma de los movimientos de un insumo es siempre su existencia.
 *
 * Vender no se detiene porque falte: la existencia queda en negativo y pide que se cuente.
 */

/** Los que usa el motor nuevo, de los que conoce la base. */
export type TipoDeMovimientoDeStock =
  | 'entrada_compra'
  | 'salida_venta'
  | 'cancelacion'
  | 'devolucion'
  | 'ajuste'
  | 'merma'
  | 'salida_consumo_interno'
  | 'inventario_inicial';

export interface MovimientoDeStock {
  readonly insumoId: string;
  readonly tipo: TipoDeMovimientoDeStock;
  /** Con signo, en la unidad del insumo. */
  readonly cantidad: string;
  readonly operacionId?: string | null;
  readonly renglonId?: string | null;
  readonly referencia?: { readonly tipo: 'orden' | 'compra' | 'conteo' | 'manual' | 'merma' | 'consumo_interno'; readonly id: string } | null;
  /** La clave de `motivos_merma`. La merma y el consumo lo llevan siempre. */
  readonly motivo?: string | null;
  readonly nota?: string | null;
  /** Vacío: ahora. */
  readonly ocurrioEn?: Date;
  /** Lo que costó esto en particular. Nulo: no se sabía. Vacío: lo que el insumo cuesta en este momento. */
  readonly costo?: number | null;
}

export interface DondeSeMueve {
  readonly organizacionId: string;
  readonly almacenId: string;
  /** Nulo: lo pidió la mesa desde su teléfono. */
  readonly empleadoId: string | null;
  readonly ahora: Date;
}

/** El almacén de una sucursal. Si no tiene ninguno, se le pone. */
export async function almacenDe(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<string> {
  const buscar = () =>
    tx
      .selectFrom('almacenes')
      .select('id')
      .where('organizacion_id', '=', organizacionId)
      .where('sucursal_id', '=', sucursalId)
      .where('activo', '=', true)
      .orderBy('principal', 'desc')
      .orderBy('created_at')
      .orderBy('id')
      .executeTakeFirst();
  const hay = await buscar();
  if (hay !== undefined) return hay.id;
  // Dos a la vez: el segundo espera y encuentra el del primero.
  await sql`select 1 from sucursales where id = ${sucursalId} for update`.execute(tx);
  const otro = await buscar();
  if (otro !== undefined) return otro.id;
  const { id } = await tx
    .insertInto('almacenes')
    .values({ organizacion_id: organizacionId, sucursal_id: sucursalId, nombre: 'Almacén', principal: true })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** Aparta lo que hay de unos insumos, siempre en orden: dos cuentas con los mismos no se esperan entre sí. */
export async function apartarExistencias(
  tx: Transaccion,
  { organizacionId, almacenId, ahora }: Pick<DondeSeMueve, 'organizacionId' | 'almacenId' | 'ahora'>,
  insumoIds: readonly string[],
): Promise<void> {
  await sql`
    insert into existencias (organizacion_id, almacen_id, insumo_id, cantidad)
    select ${organizacionId}, ${almacenId}, i.id, 0
      from insumos i
     where i.organizacion_id = ${organizacionId} and i.lleva_cuenta
       and i.id = any(${insumoIds as string[]}::uuid[])
     order by i.id
    on conflict (almacen_id, insumo_id) do update set actualizado_en = ${ahora}
  `.execute(tx);
}

/**
 * Mueve la existencia y deja su rastro, con el costo que el insumo tiene en este momento. A los que no se les
 * lleva cuenta no les hace nada.
 *
 * Lo que llega tarde —se anotó sin internet— y es de antes de un conteo no cambia lo contado: quien contó ya lo
 * vio. Ese conteo se queda con la diferencia que de verdad hubo, en un movimiento suyo.
 */
export async function moverExistencia(
  tx: Transaccion,
  donde: DondeSeMueve,
  movimientos: readonly MovimientoDeStock[],
): Promise<void> {
  if (movimientos.length === 0) return;
  const { organizacionId, almacenId, empleadoId, ahora } = donde;
  const filas = JSON.stringify(
    movimientos.map((uno, orden) => ({
      orden,
      insumo_id: uno.insumoId,
      tipo: uno.tipo,
      cantidad: uno.cantidad,
      operacion_id: uno.operacionId ?? null,
      renglon_id: uno.renglonId ?? null,
      referencia_tipo: uno.referencia?.tipo ?? null,
      referencia_id: uno.referencia?.id ?? null,
      motivo: uno.motivo ?? null,
      nota: uno.nota ?? null,
      ocurrio_en: (uno.ocurrioEn ?? ahora).toISOString(),
      costo: uno.costo ?? null,
      con_costo: uno.costo !== undefined,
    })),
  );
  await apartarExistencias(
    tx,
    donde,
    movimientos.map((uno) => uno.insumoId),
  );
  await sql`
    with pedidos as (
      select f.*, i.unidad_base, case when f.con_costo then f.costo else i.costo_exacto_dmc end as costo_exacto_dmc
        from jsonb_to_recordset(${filas}::jsonb) as f(
          orden int, insumo_id uuid, tipo text, cantidad numeric, operacion_id uuid, renglon_id uuid,
          referencia_tipo text, referencia_id uuid, motivo text, nota text, ocurrio_en timestamptz,
          costo bigint, con_costo boolean)
        join insumos i on i.id = f.insumo_id and i.organizacion_id = ${organizacionId} and i.lleva_cuenta
       where f.cantidad <> 0
    ), compensados as (
      select p.insumo_id, 'ajuste' as tipo, -sum(p.cantidad) as cantidad, c.operacion_id,
             null::uuid as renglon_id, 'conteo' as referencia_tipo, c.operacion_id as referencia_id,
             null::text as motivo, null::text as nota, c.contado_en as ocurrio_en,
             p.unidad_base, p.costo_exacto_dmc
        from pedidos p
        cross join lateral (
          select n.operacion_id, n.contado_en
            from conteos_de_insumo n
            join operaciones o on o.id = n.operacion_id
           where n.insumo_id = p.insumo_id and n.sucursal_id = (select sucursal_id from almacenes where id = ${almacenId})
             and n.contado_en >= p.ocurrio_en and n.operacion_id is distinct from p.operacion_id
             and not exists (select 1 from operaciones d where d.deshace_id = o.id)
           order by n.contado_en, o.created_at limit 1
        ) c
       group by p.insumo_id, c.operacion_id, c.contado_en, p.unidad_base, p.costo_exacto_dmc
      having sum(p.cantidad) <> 0
    ), todos as (
      select insumo_id, tipo, cantidad, operacion_id, renglon_id, referencia_tipo, referencia_id, motivo, nota,
             ocurrio_en, unidad_base, costo_exacto_dmc from pedidos
      union all
      select * from compensados
    ), escritos as (
      insert into movimientos_stock (
        organizacion_id, almacen_id, insumo_id, tipo, cantidad, unidad, costo_exacto_dmc, costo_unitario_centavos,
        operacion_id, renglon_id, referencia_tipo, referencia_id, empleado_id, motivo, nota, created_at, ocurrio_en)
      select ${organizacionId}, ${almacenId}, insumo_id, tipo, cantidad, unidad_base, costo_exacto_dmc,
             (costo_exacto_dmc + 5000) / 10000, operacion_id, renglon_id, referencia_tipo, referencia_id, ${empleadoId},
             motivo, nota, ${ahora}, nullif(ocurrio_en, ${ahora})
        from todos
    )
    update existencias e
       set cantidad = e.cantidad + t.cantidad, actualizado_en = ${ahora}
      from (select insumo_id, sum(cantidad) as cantidad from todos group by insumo_id) t
     where e.almacen_id = ${almacenId} and e.insumo_id = t.insumo_id
  `.execute(tx);
}

/**
 * Aparta la existencia de lo que movió una operación; la de un conteo, también si salió igual. Lo que llega tarde
 * escribe su parte en el conteo: con esto apartado, `loQueMovio` ya no cambia.
 */
export async function apartarLoQueMovio(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<void> {
  await sql`
    select 1 from existencias e
     where e.organizacion_id = ${organizacionId}
       and (e.almacen_id, e.insumo_id) in (
         select m.almacen_id, m.insumo_id from movimientos_stock m where m.operacion_id = ${operacionId}
          union
         select a.id, c.insumo_id from conteos_de_insumo c
           join almacenes a on a.sucursal_id = c.sucursal_id
          where c.operacion_id = ${operacionId})
     order by e.almacen_id, e.insumo_id
       for update of e
  `.execute(tx);
}

/** Lo que una operación movió de cada insumo, con todo y lo que un conteo se quedó después. */
export async function loQueMovio(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<readonly { readonly insumoId: string; readonly almacenId: string; readonly cantidad: string; readonly ocurrioEn: Date }[]> {
  const { rows } = await sql<{ insumoId: string; almacenId: string; cantidad: string; ocurrioEn: Date }>`
    select m.insumo_id as "insumoId", m.almacen_id as "almacenId",
           trim_scale(sum(m.cantidad))::text as cantidad,
           min(coalesce(m.ocurrio_en, m.created_at)) as "ocurrioEn"
      from movimientos_stock m
     where m.organizacion_id = ${organizacionId} and m.operacion_id = ${operacionId}
     group by m.insumo_id, m.almacen_id
    having sum(m.cantidad) <> 0
     order by m.insumo_id
  `.execute(tx);
  return rows;
}

export interface MovimientoHecho {
  readonly insumoId: string;
  readonly almacenId: string;
  readonly renglonId: string | null;
  readonly cantidad: string;
  /** Nulo: no se sabía. */
  readonly costo: number | null;
  readonly ocurrioEn: Date;
}

/** Cada movimiento de una operación, con su costo. Si un insumo se unió a otro después, el que se quedó. */
export async function movimientosDe(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<readonly MovimientoHecho[]> {
  const { rows } = await sql<MovimientoHecho>`
    with recursive suyo as (
      select * from movimientos_stock m where m.organizacion_id = ${organizacionId} and m.operacion_id = ${operacionId}
    ), va as (
      select i.id as era, i.id, i.unido_a from insumos i where i.id in (select insumo_id from suyo)
      union
      select va.era, i.id, i.unido_a from va join insumos i on i.id = va.unido_a
    )
    select va.id as "insumoId", s.almacen_id as "almacenId", s.renglon_id as "renglonId",
           trim_scale(s.cantidad)::text as cantidad, s.costo_exacto_dmc::float8 as costo,
           coalesce(s.ocurrio_en, s.created_at) as "ocurrioEn"
      from suyo s join va on va.era = s.insumo_id and va.unido_a is null
     order by s.id
  `.execute(tx);
  return rows;
}

/** ¿Ya se había movido en esta sucursal? Lo que se deshizo no cuenta. */
export async function seHabiaMovido(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  insumoId: string,
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from movimientos_stock m
      join almacenes a on a.id = m.almacen_id and a.sucursal_id = ${sucursalId}
     where m.organizacion_id = ${organizacionId} and m.insumo_id = ${insumoId}
       and not exists (select 1 from operaciones d
                        where d.deshace_id = m.operacion_id or (d.id = m.operacion_id and d.deshace_id is not null))
     limit 1
  `.execute(tx);
  return rows.length > 0;
}

/** Lo que decía haber de unos insumos en ese instante, en una sucursal. Los que nunca se movieron no salen. */
export async function existenciaEn(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  insumoIds: readonly string[],
  instante: Date,
): Promise<ReadonlyMap<string, string>> {
  const { rows } = await sql<{ insumoId: string; cantidad: string }>`
    select e.insumo_id as "insumoId", trim_scale(sum(e.cantidad - coalesce(d.cantidad, 0)))::text as cantidad
      from existencias e
      join almacenes a on a.id = e.almacen_id and a.sucursal_id = ${sucursalId}
      left join lateral (
        select sum(m.cantidad) as cantidad
          from movimientos_stock m
         where m.organizacion_id = e.organizacion_id and m.almacen_id = e.almacen_id
           and m.insumo_id = e.insumo_id and coalesce(m.ocurrio_en, m.created_at) > ${instante}
      ) d on true
     where e.organizacion_id = ${organizacionId} and e.insumo_id = any(${insumoIds as string[]}::uuid[])
     group by e.insumo_id
  `.execute(tx);
  return new Map(rows.map((una) => [una.insumoId, una.cantidad]));
}
