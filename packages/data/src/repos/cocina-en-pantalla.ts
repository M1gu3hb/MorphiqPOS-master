import type { ComandaDeEstacion, PlatilloEnEstacion } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { prometidaDe } from './para-llevar.ts';
import { medidaDe, pesoDe } from './renglones.ts';

/** Lo que enseñan las pantallas de cocina. Sólo lee. */

const EN_ISO = (columna: string) =>
  sql.raw(`to_char(${columna} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);

/** Un platillo como sale de la base: falta decir cuánto tarda, y la nota todavía trae la alergia. */
export interface PlatilloLeido extends Omit<PlatilloEnEstacion, 'tardaMinutos'> {
  readonly productoId: string | null;
}
export interface ComandaLeida extends Omit<ComandaDeEstacion, 'platillos'> {
  readonly platillos: readonly PlatilloLeido[];
}

/** Dos renglones iguales se preparan juntos. Con nota o por peso, nunca. */
const IGUAL_A = sql.raw(`case when i.notas is null and i.cantidad_variable is null and i.producto_id is not null then
  i.producto_id || ':' || coalesce(l.medida_id::text, i.nombre_porcion, '') || case when i.para_llevar then ':llevar:' else ':' end || coalesce((
    select md5(string_agg(o.opcion ->> 'id', ',' order by o.opcion ->> 'id'))
      from jsonb_path_query(l.opciones, '$[*].opciones[*]') as o(opcion)), '') end`);

const CANCELADO = sql`case when i.estado = 'cancelado' then json_build_object(
  'en', ${EN_ISO('coalesce(l.anulada_en, i.updated_at)')},
  'quien', (select pq.nombre from movimientos_cuenta v
              join empleos eq on eq.id = v.empleado_id
              join personas pq on pq.id = eq.persona_id
             where v.organizacion_id = i.organizacion_id and v.orden_origen_id = c.orden_id
               and v.tipo = 'anulacion_linea'
               and v.lineas @> jsonb_build_array(jsonb_build_object('renglon_id', l.id))
             order by v.created_at desc limit 1)) end`;

const PLATILLOS = sql`(
  select json_agg(json_build_object(
           'id', i.id, 'renglonId', i.orden_linea_id, 'productoId', i.producto_id, 'nombre', i.producto_nombre,
           'cantidad', i.cantidad, 'opciones', coalesce(l.opciones, '[]'::jsonb), 'nota', i.notas,
           'medida', ${medidaDe('i', 'l.medida_id')}, 'peso', ${pesoDe('i')}, 'paraLlevar', i.para_llevar,
           'estado', i.estado, 'igualA', ${IGUAL_A}, 'listoEn', ${EN_ISO('i.listo_en')},
           'alergia', coalesce(g.alergia, c.notas_alergias), 'cancelado', ${CANCELADO}
         ) order by i.orden_visual, i.id)
    from comanda_items i
    left join orden_lineas l on l.id = i.orden_linea_id
    left join portal_renglones pr on pr.id = l.portal_renglon_id
    left join portal_lugares g on g.id = pr.lugar_id
   where i.comanda_id = c.id and (i.estado <> 'cancelado' or i.cancelacion_vista_en is null))`;

export interface QueSeVe {
  readonly organizacionId: string;
  readonly sucursalId: string;
  /** Nulo: nadie, y ninguna es suya. */
  readonly empleadoId: string | null;
  /** Nula: toda la cocina. */
  readonly estacionId: string | null;
  /** Lo servido se sigue viendo desde aquí. */
  readonly servidoDesde: Date;
  /** Lo cancelado que nadie ha visto, desde aquí. */
  readonly canceladoDesde: Date;
  readonly zona: string;
}

/**
 * Los pedidos vivos, completos: lo que está en curso, lo recién servido y lo cancelado que nadie ha visto. Con una
 * estación, sólo los que tienen algo de ella, pero con lo de todas. Lo que no dice de qué estación es, es de la general.
 */
export async function leerCocina(tx: Transaccion, que: QueSeVe): Promise<readonly ComandaLeida[]> {
  const { organizacionId, sucursalId, estacionId } = que;
  const deAqui = sql`c.organizacion_id = ${organizacionId} and c.sucursal_id = ${sucursalId}
    and (${estacionId}::uuid is null or coalesce(c.estacion_preparacion_id, (
          select e.id from estaciones_preparacion e
           where e.organizacion_id = c.organizacion_id and e.es_general)) = ${estacionId}::uuid)`;
  const porVer = sql`exists (
    select 1 from comanda_items i
     where i.comanda_id = c.id and i.estado = 'cancelado' and i.cancelacion_vista_en is null)`;
  const { rows } = await sql<ComandaLeida>`
    with vivas as (
      select c.id, c.orden_id, c.ronda from comandas c
       where ${deAqui} and c.estado in ('nuevo', 'en_preparacion', 'listo')
      union all
      select c.id, c.orden_id, c.ronda from comandas c
       where ${deAqui} and c.estado = 'entregado' and c.entregada_en >= ${que.servidoDesde}
      union all
      select c.id, c.orden_id, c.ronda from comandas c
       where ${deAqui} and c.estado = 'cancelado' and c.updated_at >= ${que.canceladoDesde} and ${porVer}
    )
    select c.id, c.orden_id as "cuentaId", c.orden_id || ':' || coalesce(c.ronda::text, c.id::text) as "pedidoId",
           m.numero as mesa, c.ronda,
           case when o.canal = 'llevar' and c.mesa_id is null and o.numero_pedido is not null
                then json_build_object('numero', o.numero_pedido, 'nombre', o.nombre_pedido,
                                       'prometida', ${prometidaDe(que.zona)}) end as "paraLlevar",
           json_build_object('id', c.estacion_preparacion_id, 'nombre', coalesce(c.estacion_nombre, 'Cocina'),
                             'color', coalesce(c.estacion_color, '#4A5568')) as estacion,
           p.nombre as atiende, coalesce(o.empleado_atiende_id = ${que.empleadoId}::uuid, false) as "esMia",
           case c.estado when 'nuevo' then 'pendiente' else c.estado end as estado,
           o.estado in ('pagada', 'reembolsada') as cobrada,
           ${EN_ISO('c.created_at')} as entro, ${EN_ISO('c.iniciada_en')} as empezo,
           ${EN_ISO('c.lista_en')} as salio, ${EN_ISO('c.entregada_en')} as servida,
           ${PLATILLOS} as platillos
      from comandas c
      join ordenes o on o.id = c.orden_id and o.organizacion_id = c.organizacion_id
      left join mesas m on m.id = c.mesa_id
      left join empleos e on e.id = o.empleado_atiende_id
      left join personas p on p.id = e.persona_id
     where c.organizacion_id = ${organizacionId} and c.sucursal_id = ${sucursalId}
       and exists (select 1 from vivas v
                    where v.id = c.id or (v.orden_id = c.orden_id and v.ronda = c.ronda))
       and (c.estado <> 'cancelado' or ${porVer})
     order by c.created_at, c.id
  `.execute(tx);
  return rows;
}

/**
 * Lo que suele tardar cada platillo, en minutos: la mitad de sus últimas `veces`. Si no hay, lo que dice su ficha. El
 * que salió en el instante en que se empezó no cuenta: nadie avisó cuándo lo empezaba.
 */
export async function loQueTardan(
  tx: Transaccion,
  organizacionId: string,
  productos: readonly string[],
  veces: number,
): Promise<ReadonlyMap<string, number>> {
  if (productos.length === 0) return new Map();
  const { rows } = await sql<{ id: string; minutos: number | null }>`
    select p.id, coalesce(t.minutos, nullif(p.minutos_preparacion, 0)::int) as minutos
      from productos p
      left join lateral (
        select case when count(*) > 0 then
                 greatest(1, round(percentile_cont(0.5) within group (order by u.segundos) / 60))::int end as minutos
          from (select extract(epoch from i.listo_en - coalesce(i.iniciado_en, i.created_at)) as segundos
                  from comanda_items i
                 where i.organizacion_id = p.organizacion_id and i.producto_id = p.id
                   and i.listo_en > coalesce(i.iniciado_en, i.created_at)
                 order by i.listo_en desc limit ${veces}) u) t on true
     where p.organizacion_id = ${organizacionId} and p.id = any(${productos}::uuid[])
  `.execute(tx);
  return new Map(rows.flatMap(({ id, minutos }) => (minutos === null ? [] : [[id, minutos] as const])));
}
