import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { yaCobrada } from './cajas.ts';

/** Cómo le fue a una sucursal en unos días: lo que se cobró menos lo que se devolvió, cada cosa en su día. Sólo lee. */

export interface QuePeriodo {
  readonly organizacionId: string;
  readonly sucursalId: string;
  /** Días de trabajo, los dos incluidos. */
  readonly desde: string;
  readonly hasta: string;
  readonly zona: string;
  readonly horaCambio: string;
}

export const inicia = ({ zona, horaCambio }: QuePeriodo, dia: string, mas = 0) =>
  sql`((${dia}::date + ${mas}::int + ${horaCambio}::time) at time zone ${zona})`;

export const enEsosDias = (que: QuePeriodo, cuando: RawBuilder<unknown>) =>
  sql`${cuando} >= ${inicia(que, que.desde)} and ${cuando} < ${inicia(que, que.hasta, 1)}`;

/** Las que se terminaron de cobrar esos días, y lo que se devolvió esos días aunque la venta sea de otro. */
export const cobradas = (que: QuePeriodo) => sql`
  cobradas as materialized (
    select o.id, o.estado, o.cerrada_en, o.empleado_atiende_id, o.total_centavos, o.descuento_centavos, o.descuento_motivo,
           o.created_at, o.mesa_id, o.personas
      from ordenes o
     where o.organizacion_id = ${que.organizacionId} and o.sucursal_id = ${que.sucursalId}
       and o.estado in ('pagada', 'parcialmente_reembolsada', 'reembolsada')
       and ${enEsosDias(que, sql`o.cerrada_en`)}
  ),
  regresado as materialized (
    select d.id, d.orden_id, o.estado, o.empleado_atiende_id, coalesce(d.pago_id, d.de_pago_id) as pago_id, d.metodo,
           d.created_at, case when o.iva_incluido = false then coalesce(o.iva_bp, 0) else 0 end as iva_aparte_bp, d.monto_centavos - d.propina_centavos as monto, d.propina_centavos as propina
      from devoluciones d join ordenes o on o.id = d.orden_id and ${yaCobrada}
     where o.organizacion_id = ${que.organizacionId} and o.sucursal_id = ${que.sucursalId}
       and o.estado in ('pagada', 'parcialmente_reembolsada', 'reembolsada')
       and ${enEsosDias(que, sql`d.created_at`)}
  )`;

/** De qué día de trabajo es. */
export const diaDe = ({ zona, horaCambio }: QuePeriodo, cuando: RawBuilder<unknown>) =>
  sql`((${cuando} at time zone ${zona}) - ${horaCambio}::time::interval)::date`;

/** Lo vendido por día, menos lo que se devolvió ese día. Los días sin nada no salen. */
export async function ventaPorDia(
  tx: Transaccion,
  que: QuePeriodo,
): Promise<ReadonlyMap<string, bigint>> {
  const { rows } = await sql<{ dia: string; venta: bigint }>`
    with ${cobradas(que)}
    select to_char(${diaDe(que, sql`m.cuando`)}, 'YYYY-MM-DD') as dia,
           sum(m.monto)::bigint as venta
      from (select o.cerrada_en as cuando, o.total_centavos as monto from cobradas o
            union all select r.created_at, -r.monto from regresado r) m
     group by 1
  `.execute(tx);
  return new Map(rows.map(({ dia, venta }) => [dia, venta]));
}

export interface PlatilloVendido {
  readonly nombre: string;
  readonly seccion: string | null;
  readonly vendidos: string;
  readonly ventaCentavos: bigint;
  readonly insumosCentavos: bigint | null;
}

/** Cada platillo junto, aunque le hayan cambiado el nombre. El que ya no existe, con el nombre con que se vendió. */
export async function platillosVendidos(
  tx: Transaccion,
  que: QuePeriodo,
): Promise<readonly PlatilloVendido[]> {
  const { rows } = await sql<PlatilloVendido>`
    with ${cobradas(que)},
    movido as (
      select l.id, l.cantidad, l.total_centavos as monto
        from cobradas o join orden_lineas l on l.orden_id = o.id
      union all
      -- Un renglón se guarda sin el IVA que va aparte; lo que se devolvió de él, con el suyo.
      select x.orden_linea_id, -x.cantidad, -round(x.monto_centavos * 10000.0 / (10000 + r.iva_aparte_bp))
        from regresado r join devoluciones_lineas x on x.devolucion_id = r.id
      union all
      -- La que se canceló completa sin decir platillos: de cada uno, lo que le quedaba, el día en que salió lo último.
      select l.id, coalesce(y.cantidad, 0) - l.cantidad,
             round(coalesce(y.monto, 0) * 10000.0 / (10000 + r.iva_aparte_bp)) - l.total_centavos
        from (select distinct r.orden_id, r.iva_aparte_bp from regresado r
               where r.estado = 'reembolsada' and r.monto > 0
                 and not exists (select 1 from devoluciones z
                                  where z.orden_id = r.orden_id and z.created_at > r.created_at
                                    and z.monto_centavos > z.propina_centavos)) r
        join orden_lineas l on l.orden_id = r.orden_id
        left join lateral (
          select sum(x.cantidad) as cantidad, sum(x.monto_centavos) as monto
            from devoluciones_lineas x where x.orden_linea_id = l.id) y on true
       where l.cantidad > coalesce(y.cantidad, 0)
    )
    select coalesce(max(p.nombre), max(l.producto_nombre)) as nombre, max(k.nombre) as seccion,
           trim_scale(sum(m.cantidad))::text as vendidos, sum(m.monto)::bigint as "ventaCentavos",
           case when bool_and(l.costo_unitario_centavos > 0)
             then round(sum(l.costo_unitario_centavos * m.cantidad))::bigint
           end as "insumosCentavos"
      from movido m
      join orden_lineas l on l.id = m.id and l.anulada_en is null and l.cortesia_motivo is null
      left join productos p on p.id = l.producto_id
      left join categorias k on k.id = p.categoria_id
     group by coalesce(l.producto_id::text, l.producto_nombre)
    having sum(m.cantidad) <> 0 or sum(m.monto) <> 0
     order by "ventaCentavos" desc, nombre
  `.execute(tx);
  return rows;
}

export interface LoDeUnMesero {
  readonly nombre: string | null;
  readonly mesas: number;
  readonly ventaCentavos: bigint;
  readonly propinaCentavos: bigint;
}

/**
 * De quién es la propina del pago `q`: lo que dice el pago, como en el corte. Sólo de los del motor viejo, que no lo anotaba (tampoco
 * lo de cocina), se toma de su cuenta: uno que se cobró sin nadie sigue sin asignar aunque después alguien la atienda.
 */
const suPropina = (deLaCuenta: RawBuilder<unknown>) =>
  sql`coalesce(q.empleado_atiende_id, case when q.propina_cocina_pct is null then ${deLaCuenta} end)`;

/** La venta es de quien atiende la cuenta; la propina, de quien la atendía cuando se pagó. */
export async function loDeCadaMesero(
  tx: Transaccion,
  que: QuePeriodo,
): Promise<readonly LoDeUnMesero[]> {
  const { rows } = await sql<LoDeUnMesero>`
    with ${cobradas(que)},
    partes as (
      select o.empleado_atiende_id as de, count(*) filter (where o.estado <> 'reembolsada') as mesas,
             sum(o.total_centavos) as venta, 0::numeric as propina
        from cobradas o group by 1
      union all
      select ${suPropina(sql`o.empleado_atiende_id`)}, 0, 0, sum(q.propina_centavos)
        from cobradas o join pagos q on q.orden_id = o.id and ${queVale}
       group by 1
      union all
      select r.empleado_atiende_id, 0, -sum(r.monto), 0 from regresado r group by 1
      union all
      select ${suPropina(sql`r.empleado_atiende_id`)}, 0, 0, -sum(r.propina)
        from regresado r left join pagos q on q.id = r.pago_id
       group by 1
    )
    select max(n.nombre) as nombre, sum(t.mesas)::int as mesas, sum(t.venta)::bigint as "ventaCentavos",
           sum(t.propina)::bigint as "propinaCentavos"
      from partes t
      left join empleos e on e.id = t.de
      left join personas n on n.id = e.persona_id
     group by t.de
    having sum(t.mesas) > 0 or sum(t.venta) <> 0 or sum(t.propina) <> 0
     order by "ventaCentavos" desc, nombre
  `.execute(tx);
  return rows;
}

/** El que se quitó mientras se seguía cobrando no cuenta: se volvió a cobrar. */
const queVale = sql`not exists (select 1 from devoluciones d where d.pago_id = q.id and not ${yaCobrada})`;

/** Lo que entró por cada forma de pago, menos lo que salió por ella. Sin propina. */
export async function porFormaDePago(
  tx: Transaccion,
  que: QuePeriodo,
): Promise<readonly { readonly forma: string; readonly montoCentavos: bigint }[]> {
  const { rows } = await sql<{ forma: string; montoCentavos: bigint }>`
    with ${cobradas(que)},
    partes as (
      select q.metodo, q.monto_centavos as monto
        from cobradas o join pagos q on q.orden_id = o.id and ${queVale}
      union all
      select r.metodo, -r.monto from regresado r
    )
    select metodo as forma, sum(monto)::bigint as "montoCentavos"
      from partes group by metodo having sum(monto) <> 0
     order by "montoCentavos" desc, forma
  `.execute(tx);
  return rows;
}

export interface NoCobrado {
  readonly clase: 'descuento' | 'cortesia' | 'cancelacion';
  readonly motivo: string | null;
  readonly veces: number;
  readonly montoCentavos: bigint;
}

/** Lo que se dejó de cobrar, por motivo. Lo cancelado es del día en que se canceló, se haya cobrado la cuenta o no. */
export async function loQueNoSeCobro(
  tx: Transaccion,
  que: QuePeriodo,
): Promise<readonly NoCobrado[]> {
  const { rows } = await sql<NoCobrado>`
    with ${cobradas(que)},
    cortesias as (
      select o.id, l.cortesia_motivo as motivo, l.descuento_centavos as monto
        from cobradas o join orden_lineas l on l.orden_id = o.id
       where o.estado <> 'reembolsada' and l.cortesia_motivo is not null and l.anulada_en is null
    ),
    todos as (
      select 'descuento' as clase, o.descuento_motivo as motivo,
             o.descuento_centavos - coalesce((select sum(c.monto) from cortesias c where c.id = o.id), 0) as monto
        from cobradas o where o.estado <> 'reembolsada' and o.descuento_centavos > 0
      union all
      select 'cortesia', c.motivo, c.monto from cortesias c
      union all
      select 'cancelacion', l.motivo_anulacion, l.total_centavos
        from orden_lineas l join ordenes o on o.id = l.orden_id
       where l.organizacion_id = ${que.organizacionId} and o.sucursal_id = ${que.sucursalId}
         and l.anulada_en >= ${inicia(que, que.desde)} and l.anulada_en < ${inicia(que, que.hasta, 1)}
    )
    select clase, nullif(trim(motivo), '') as motivo, count(*)::int as veces, sum(monto)::bigint as "montoCentavos"
      from todos where monto > 0
     group by 1, 2
     order by "montoCentavos" desc, clase, motivo
  `.execute(tx);
  return rows;
}
