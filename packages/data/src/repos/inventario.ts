import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Lo que se pregunta del inventario: cuánto se gasta, hasta dónde se llenó y qué le ha pasado a cada insumo. */

/** Cuándo empieza el día de trabajo del negocio, y cuál es hoy. */
export interface DiaDelNegocio {
  readonly zona: string;
  /** «HH:MM». */
  readonly horaCambio: string;
  /** `AAAA-MM-DD`. */
  readonly hoy: string;
}

const instante = sql`coalesce(m.ocurrio_en, m.created_at)`;
const diaDe = ({ zona, horaCambio }: DiaDelNegocio) =>
  sql`((${instante} at time zone ${zona}) - ${horaCambio}::time::interval)::date`;
/** El instante en que empezó un día de trabajo. */
const empieza = ({ zona, horaCambio, hoy }: DiaDelNegocio, diasAntes: number) =>
  sql`((${hoy}::date - ${diasAntes}::int + ${horaCambio}::time) at time zone ${zona})`;
const deshecho = sql`exists (select 1 from operaciones d where d.deshace_id = m.operacion_id)`;

const DIAS_DE_GASTO = 28;
const DIAS_DEL_FRASCO = 60;

export interface GastoDeInsumos {
  /** Cuántos días de trabajo se vendió algo, sin contar hoy. */
  readonly dias: number;
  /** Desde hace cuántos días hay datos. */
  readonly desdeHace: number;
  /** Lo que se fue de cada insumo en esos días. */
  readonly gastado: ReadonlyMap<string, string>;
}

/** Lo que se gastó en los últimos 28 días, sin contar hoy: ventas, merma y consumo, menos lo que regresó. */
export async function loGastado(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  dia: DiaDelNegocio,
): Promise<GastoDeInsumos> {
  const { rows } = await sql<{ insumoId: string; gastado: string; dias: number; desdeHace: number }>`
    with g as materialized (
      select m.insumo_id, m.cantidad, m.tipo, ${diaDe(dia)} as dia
        from movimientos_stock m
        join almacenes a on a.id = m.almacen_id and a.sucursal_id = ${sucursalId}
       where m.organizacion_id = ${organizacionId}
         and m.tipo in ('salida_venta', 'cancelacion', 'devolucion', 'merma', 'salida_consumo_interno')
         and ${instante} >= ${empieza(dia, DIAS_DE_GASTO)} and ${instante} < ${empieza(dia, 0)}
         and not ${deshecho}
    )
    select g.insumo_id as "insumoId", trim_scale(greatest(-sum(g.cantidad), 0))::text as gastado,
           (select count(distinct dia)::int from g where tipo = 'salida_venta') as dias,
           (select ${dia.hoy}::date - min(dia) from g) as "desdeHace"
      from g
     group by g.insumo_id
  `.execute(tx);
  return {
    dias: rows[0]?.dias ?? 0,
    desdeHace: rows[0]?.desdeHace ?? 0,
    gastado: new Map(rows.map((una) => [una.insumoId, una.gastado])),
  };
}

/** Lo más que ha habido de cada insumo en 60 días, con lo de ahora. */
export async function loMasLleno(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  ahora: Date,
): Promise<ReadonlyMap<string, string>> {
  const { rows } = await sql<{ insumoId: string; lleno: string }>`
    select x.insumo_id as "insumoId", trim_scale(greatest(max(x.hubo), 0))::text as lleno
      from (
        select e.insumo_id, e.cantidad as hubo
          from (select insumo_id, sum(cantidad) as cantidad from existencias
                  join almacenes a on a.id = almacen_id and a.sucursal_id = ${sucursalId}
                 group by insumo_id) e
        union all
        select m.insumo_id, e.cantidad - coalesce(sum(m.cantidad) over (
                 partition by m.insumo_id order by ${instante} desc, m.id desc
                 rows between unbounded preceding and 1 preceding), 0)
          from movimientos_stock m
          join almacenes a on a.id = m.almacen_id and a.sucursal_id = ${sucursalId}
          join (select insumo_id, sum(cantidad) as cantidad from existencias
                  join almacenes b on b.id = almacen_id and b.sucursal_id = ${sucursalId}
                 group by insumo_id) e on e.insumo_id = m.insumo_id
         where m.organizacion_id = ${organizacionId}
           and ${instante} >= ${ahora}::timestamptz - ${DIAS_DEL_FRASCO} * interval '1 day'
      ) x
     group by x.insumo_id
  `.execute(tx);
  return new Map(rows.map((una) => [una.insumoId, una.lleno]));
}

/** Los proveedores a los que ya se les compró hoy. */
export async function yaVinieron(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  hoy: string,
): Promise<ReadonlySet<string>> {
  const filas = await tx
    .selectFrom('compras')
    .select('proveedor_id')
    .distinct()
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('fecha', '=', hoy)
    .where('proveedor_id', 'is not', null)
    // La que se deshizo no cuenta: hoy no vino.
    .where((eb) =>
      eb.not(
        eb.exists(
          eb.selectFrom('operaciones as d').select('d.id').whereRef('d.deshace_id', '=', 'compras.operacion_id'),
        ),
      ),
    )
    .execute();
  return new Set(filas.flatMap((fila) => fila.proveedor_id ?? []));
}

export interface MovimientoGuardado {
  readonly clave: string;
  readonly operacionId: string | null;
  readonly tipo: string;
  /** El tipo de su operación, o de la que deshace. */
  readonly deQue: string | null;
  readonly esDeshacer: boolean;
  readonly deshecho: boolean;
  readonly cuando: Date;
  readonly cantidad: string;
  readonly quedo: string;
  readonly valorCentavos: bigint | null;
  readonly quien: { readonly id: string; readonly nombre: string } | null;
  /** De cuántas cuentas es: las ventas de un día van juntas. */
  readonly cuentas: number;
  readonly cuentaId: string | null;
  readonly mesa: number | null;
  readonly compraId: string | null;
  readonly nota: string | null;
  readonly proveedor: string | null;
  readonly motivo: string | null;
  readonly escrito: string | null;
  /** Dónde sigue la página. */
  readonly lugar: string;
}

/**
 * La historia de un insumo y de los que se unieron con él, de lo más nuevo a lo más viejo. Lo que se vendió
 * en un día de trabajo es un solo renglón, y lo de una operación también.
 */
export async function historiaDe(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  insumoId: string,
  { dia, sigue, cuantos }: { readonly dia: DiaDelNegocio; readonly sigue: string | null; readonly cuantos: number },
): Promise<readonly MovimientoGuardado[]> {
  const { rows } = await sql<MovimientoGuardado>`
    with recursive suyos as (
      select id from insumos where id = ${insumoId} and organizacion_id = ${organizacionId}
      union
      select i.id from insumos i join suyos s on i.unido_a = s.id
    ), hay as (
      select coalesce(sum(e.cantidad), 0) as cantidad
        from existencias e
        join almacenes a on a.id = e.almacen_id and a.sucursal_id = ${sucursalId}
       where e.insumo_id in (select id from suyos)
    ), t as (
      select m.id, m.tipo, m.cantidad, m.costo_exacto_dmc, m.operacion_id, m.referencia_tipo, m.referencia_id,
             m.empleado_id, m.motivo, m.nota, m.ocurrio_en, m.created_at
        from movimientos_stock m
        join almacenes a on a.id = m.almacen_id and a.sucursal_id = ${sucursalId}
       where m.organizacion_id = ${organizacionId} and m.insumo_id in (select id from suyos)
       union all
      -- Un conteo que salió igual no movió nada, pero se hizo, y también se deshace.
      select n.operacion_id, 'ajuste', 0, n.costo_exacto_dmc, n.operacion_id, 'conteo', n.operacion_id,
             n.empleado_id, null, null, n.contado_en, n.contado_en
        from conteos_de_insumo n
       where n.organizacion_id = ${organizacionId} and n.sucursal_id = ${sucursalId}
         and n.insumo_id in (select id from suyos)
         and not exists (select 1 from movimientos_stock m where m.operacion_id = n.operacion_id)
    ), c as (
      select m.*, ${instante} as en, o.tipo as op_tipo, o.deshace_id, o.motivo as op_motivo, o.nota as op_nota,
             b.tipo as base_tipo,
             case when m.tipo in ('salida_venta', 'cancelacion') and m.operacion_id is null
                  then m.tipo || ' ' || ${diaDe(dia)}::text
                  else coalesce(m.operacion_id, m.id)::text end as clave
        from t m
        left join operaciones o on o.id = m.operacion_id
        left join operaciones b on b.id = o.deshace_id
    ), n as (
      -- Lo que deshace a otra se guarda con su misma hora: entre dos iguales manda cuál se guardó primero.
      select c.*, min(c.created_at) over (partition by c.clave, c.en) as nacio from c
    ), m as (
      select n.*, (select cantidad from hay) - coalesce(sum(n.cantidad) over (
               order by n.en desc, n.nacio desc, n.clave desc, n.created_at desc, n.id desc
               rows between unbounded preceding and 1 preceding), 0) as quedo
        from n
    ), j as (
      select m.clave, max(m.en) as cuando, sum(m.cantidad) as cantidad,
             (array_agg(m.nacio order by m.en desc))[1] as nacio,
             (array_agg(m.quedo order by m.en desc, m.created_at desc, m.id desc))[1] as quedo,
             case when bool_and(m.costo_exacto_dmc > 0) then
               round(sum(m.cantidad * m.costo_exacto_dmc) / 10000)::bigint end as valor,
             count(distinct m.referencia_id)::int as cuentas,
             min(m.tipo) as tipo, (array_agg(m.operacion_id))[1] as operacion_id, min(m.op_tipo) as op_tipo,
             (array_agg(m.deshace_id))[1] as deshace_id, min(m.base_tipo) as base_tipo,
             min(coalesce(m.motivo, m.op_motivo)) as motivo, min(coalesce(m.nota, m.op_nota)) as escrito,
             min(m.referencia_tipo) as referencia_tipo, (array_agg(m.referencia_id))[1] as referencia_id,
             (array_agg(m.empleado_id))[1] as empleado_id
        from m
       where coalesce(m.op_tipo, '') <> 'union'
       group by m.clave
    )
    select j.clave, j.operacion_id as "operacionId", j.tipo, coalesce(j.base_tipo, j.op_tipo) as "deQue",
           j.deshace_id is not null as "esDeshacer",
           exists (select 1 from operaciones d where d.deshace_id = j.operacion_id) as deshecho,
           j.cuando, trim_scale(j.cantidad)::text as cantidad, trim_scale(j.quedo)::text as quedo,
           j.valor as "valorCentavos",
           case when j.cuentas = 1 or j.operacion_id is not null then
             (select jsonb_build_object('id', em.id, 'nombre', pe.nombre)
                from empleos em join personas pe on pe.id = em.persona_id where em.id = j.empleado_id) end as quien,
           j.cuentas, case when j.cuentas = 1 and j.referencia_tipo in ('orden', 'anulacion') then j.referencia_id end as "cuentaId",
           case when j.cuentas = 1 then me.numero end as mesa,
           c.id as "compraId", c.factura_folio as nota, c.proveedor_nombre as proveedor,
           mo.etiqueta as motivo, j.escrito,
           j.cuando::text || '|' || j.nacio::text || '|' || j.clave as lugar
      from j
      left join ordenes od on j.referencia_tipo in ('orden', 'anulacion') and od.id = j.referencia_id
      left join mesas me on me.id = od.mesa_id
      left join compras c on j.referencia_tipo = 'compra' and c.id = j.referencia_id
      left join motivos_merma mo on mo.clave = j.motivo
     where ${sigue}::text is null
        or (j.cuando, j.nacio, j.clave) < (split_part(${sigue}::text, '|', 1)::timestamptz,
                                           split_part(${sigue}::text, '|', 2)::timestamptz, split_part(${sigue}::text, '|', 3))
     order by j.cuando desc, j.nacio desc, j.clave desc
     limit ${cuantos}
  `.execute(tx);
  return rows;
}

interface HechoPor {
  readonly operacionId: string;
  readonly quien: { readonly id: string; readonly nombre: string };
  readonly sucursal: { readonly id: string; readonly nombre: string };
}

export interface UnionGuardada extends HechoPor {
  readonly cuando: Date;
  readonly seQueda: { readonly id: string; readonly nombre: string };
  readonly seVa: { readonly id: string; readonly nombre: string };
  /** Los que se hicieron ya unidos y siguen valiendo, en cualquier sucursal: mientras estén, no se separan. */
  readonly conteos: readonly (HechoPor & { readonly cuando: string; readonly conto: string })[];
}

/** Los insumos que siguen unidos. El último va primero: en una cadena es el que se puede separar. */
export async function losUnidos(tx: Transaccion, organizacionId: string): Promise<readonly UnionGuardada[]> {
  const { rows } = await sql<UnionGuardada>`
    with quien as (
      select em.id, jsonb_build_object('id', em.id, 'nombre', p.nombre) as quien
        from empleos em join personas p on p.id = em.persona_id where em.organizacion_id = ${organizacionId}
    ), donde as (
      select s.id, jsonb_build_object('id', s.id, 'nombre', s.nombre) as sucursal
        from sucursales s where s.organizacion_id = ${organizacionId}
    )
    select o.id as "operacionId", o.hecha_en as cuando, quien.quien, donde.sucursal,
           jsonb_build_object('id', q.id, 'nombre', q.nombre) as "seQueda",
           jsonb_build_object('id', v.id, 'nombre', v.nombre) as "seVa",
           coalesce((
             select jsonb_agg(jsonb_build_object('operacionId', c.operacion_id, 'cuando', c.contado_en,
                                                 'conto', trim_scale(c.conto)::text, 'quien', qc.quien,
                                                 'sucursal', dc.sucursal)
                              order by c.contado_en desc, c.operacion_id)
               from conteos_de_insumo c
               join quien qc on qc.id = c.empleado_id
               join donde dc on dc.id = c.sucursal_id
              where c.insumo_id = q.id and c.contado_en >= o.hecha_en
                and not exists (select 1 from operaciones d where d.deshace_id = c.operacion_id)
           ), '[]') as conteos
      from operaciones o
      join insumos v on v.id = (o.detalle ->> 'seVa')::uuid
      join insumos q on q.id = (o.detalle ->> 'seQueda')::uuid and v.unido_a = q.id
      join quien on quien.id = o.empleado_id
      join donde on donde.id = o.sucursal_id
     where o.organizacion_id = ${organizacionId} and o.tipo = 'union' and o.deshace_id is null
       and not exists (select 1 from operaciones d where d.deshace_id = o.id)
     order by o.hecha_en desc, o.created_at desc, o.id
  `.execute(tx);
  return rows;
}
