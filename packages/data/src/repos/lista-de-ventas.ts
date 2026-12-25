import { COINCIDE_POR, type CoincidePor, type EstadoDeVenta, type FormaCobrada } from '@morphiqpos/contracts';
import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { ANTICIPO_POR_USAR } from './anticipos.ts';
import { yaCobrada } from './cajas.ts';

/** Encontrar una venta entre todas las de una sucursal. Sólo lee. */

const EN_ISO = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';
/** Por qué forma de pago se puede preguntar aquí. El motor viejo tenía más. */
/** Como se dicen: primero su anticipo. */
const FORMAS: readonly FormaCobrada[] = ['anticipo', 'efectivo', 'tarjeta', 'transferencia'];
/** Con menos cifras, «7» saldría en uno de cada diez folios. */
const CIFRAS_DE_UN_FOLIO_CORTADO = 3;
const CIFRAS_DE_UN_TELEFONO_CORTADO = 4;
const MESA_MAYOR = 999;

/** Un pedazo de lo que se busca, ya entendido. */
export type PedazoBuscado =
  | {
      readonly que: 'numero';
      readonly digitos: string;
      readonly monto: { readonly desde: bigint; readonly hasta: bigint } | null;
      readonly soloMonto: boolean;
    }
  | { readonly que: 'folio'; readonly digitos: string }
  /** Sin acentos, sin mayúsculas y sin signos. */
  | { readonly que: 'texto'; readonly texto: string };
export interface LugarBuscado {
  readonly que: 'mesa' | 'pedido';
  readonly numero: number;
}

export interface QueVentas {
  readonly organizacionId: string;
  readonly sucursalId: string;
  /** Sólo las que atendió o cobró. Nulo: las de todos. */
  readonly deEmpleadoId: string | null;
  /** Un día de trabajo. Las abiertas son del de hoy, aunque lleven más. Nulo: todos. */
  readonly dia: { readonly fecha: string; readonly esHoy: boolean } | null;
  readonly zona: string;
  readonly horaCambio: string;
  readonly estado: EstadoDeVenta | null;
  readonly cajaId: string | null;
  /** Sólo ésa. */
  readonly cuentaId?: string;
  /** Salen las que coinciden con el lugar y con todos los pedazos. */
  readonly busca: { readonly lugar: LugarBuscado | null; readonly pedazos: readonly PedazoBuscado[] };
  /** Dónde va en la lista la última que ya se vio. */
  readonly despuesDe: { readonly grupo: number; readonly cuando: string; readonly cuentaId: string } | null;
  readonly cuantas: number;
}

export interface VentaLeida {
  readonly cuentaId: string;
  readonly serie: string;
  readonly folio: string | null;
  readonly estado: EstadoDeVenta;
  readonly mesas: readonly number[];
  readonly paraLlevar: { readonly numero: number; readonly nombre: string | null } | null;
  readonly cuando: string;
  readonly atiende: string | null;
  readonly cobro: string | null;
  readonly totalCentavos: number;
  readonly propinaCentavos: number;
  readonly faltaCentavos: number;
  readonly devueltoCentavos: number;
  readonly propinaDevueltaCentavos: number;
  readonly metodos: readonly FormaCobrada[];
  readonly platillos: readonly { readonly nombre: string; readonly cantidad: number }[];
  readonly coincide: readonly CoincidePor[];
  /** Con `cuando` y `cuentaId`, dónde va en la lista. */
  readonly grupo: number;
}
type FilaDeVenta = Omit<VentaLeida, 'coincide'> & { readonly por: readonly number[] };

export interface SumaLeida {
  readonly cobradoCentavos: number;
  readonly propinaCentavos: number;
  readonly devueltoCentavos: number;
  readonly propinaDevueltaCentavos: number;
  readonly porCobrarCentavos: number;
  readonly porEstado: Readonly<Partial<Record<EstadoDeVenta, number>>>;
  readonly regresadoEseDia: { readonly consumoCentavos: number; readonly propinaCentavos: number } | null;
}

export interface VentasLeidas {
  readonly ventas: readonly VentaLeida[];
  readonly suma: SumaLeida;
}

const peso = (por: CoincidePor) => sql.lit(COINCIDE_POR.indexOf(por));
/** Sin acentos y con los signos como espacios; los apóstrofos se quitan. `clave_texto` por cada venta sale muy caro. */
const DE = 'áéíóúüñÁÉÍÓÚÜÑ-/.,()&+';
const A = 'aeiouunaeiouun        ';
/** Alguna de sus palabras empieza así. Lo que se busca ya viene igual de llano. */
const empieza = (columna: RawBuilder<unknown>, texto: string) =>
  sql`' ' || translate(lower(${columna}), ${`${DE}'’`}, ${A}) like ${`% ${texto}%`}`;

/** Los nombres son pocos y los renglones muchos: primero cuáles nombres, y luego qué ventas llevan uno. */
const loLlevan = (texto: string) => sql`(
  select o.id from candidatas o join orden_lineas l on l.orden_id = o.id
   where (l.anulada_en is null or o.estado = 'cancelada')
     and l.producto_nombre in (select n.nombre from nombres n where ${empieza(sql`n.nombre`, texto)}))`;

const seLlama = (organizacionId: string, texto: string) => sql`(
  select e.id from empleos e join personas p on p.id = e.persona_id
   where e.organizacion_id = ${organizacionId} and ${empieza(sql`p.nombre`, texto)})`;

/** En qué coincide una venta con un pedazo, como su lugar en `COINCIDE_POR`. Nulo: en nada. */
function enQueCoincide(organizacionId: string, pedazo: PedazoBuscado): RawBuilder<number | null> {
  if (pedazo.que === 'texto') {
    const { texto } = pedazo;
    // Una letra sola la tiene cualquiera.
    if (texto.length < 2) return sql`null::int`;
    const suyo = seLlama(organizacionId, texto);
    return sql`case
      when ${empieza(sql`v.mesa_nombre`, texto)} then ${peso('mesa')}
      when v.atiende_id in ${suyo} or v.cobro_id in ${suyo}
        or ${empieza(sql`v.cliente`, texto)} then ${peso('persona')}
      when v.id in ${loLlevan(texto)} then ${peso('platillo')}
      when exists (select 1 from unnest(v.metodos) f where f like ${`${texto}%`}) then ${peso('forma')} end`;
  }
  const { digitos } = pedazo;
  const entero = digitos.replace(/^0+(?=\d)/, '');
  const porFolio =
    entero.length < CIFRAS_DE_UN_FOLIO_CORTADO
      ? sql`v.folio::text = ${entero}`
      : sql`v.folio::text like ${`%${entero}`}`;
  if (pedazo.que === 'folio') return sql`case when ${porFolio} then ${peso('folio')} end`;
  const { monto, soloMonto } = pedazo;
  const porMonto =
    monto === null
      ? sql`false`
      : sql`v.total between ${monto.desde} and ${monto.hasta}
          or v.total + v.propina between ${monto.desde} and ${monto.hasta}
          or (v.devuelto > 0 and v.devuelto + v.propina_devuelta between ${monto.desde} and ${monto.hasta})`;
  if (soloMonto) return sql`case when ${porMonto} then ${peso('monto')} end`;
  const porMesa = Number(entero) <= MESA_MAYOR ? sql`(${Number(entero)}::int = any(v.mesas) or v.pedido = ${Number(entero)}::int)` : sql`false`;
  const porTelefono =
    digitos.length < CIFRAS_DE_UN_TELEFONO_CORTADO
      ? sql`false`
      : sql`regexp_replace(v.telefono, '\\D', '', 'g') like ${`%${digitos}%`}`;
  return sql`case when ${porFolio} then ${peso('folio')} when ${porMesa} then ${peso('mesa')}
    when ${porMonto} then ${peso('monto')} when ${porTelefono} then ${peso('telefono')} end`;
}

const enEseLugar = ({ que, numero }: LugarBuscado): RawBuilder<number | null> =>
  sql`case when ${numero}::int = ${sql.raw(que === 'mesa' ? 'any(v.mesas)' : 'v.pedido')} then ${peso('mesa')} end`;

const enElDia = ({ zona, horaCambio }: QueVentas, fecha: string, momento: RawBuilder<unknown>) => {
  const inicia = (dia: RawBuilder<unknown>) => sql`((${dia} + ${horaCambio}::time) at time zone ${zona})`;
  return sql`(${momento} >= ${inicia(sql`${fecha}::date`)} and ${momento} < ${inicia(sql`(${fecha}::date + 1)`)})`;
};
const suyas = ({ organizacionId, deEmpleadoId }: QueVentas) =>
  deEmpleadoId === null
    ? sql`true`
    : sql`(o.empleado_atiende_id = ${deEmpleadoId} or o.empleado_cobra_id = ${deEmpleadoId}
           or o.id in (select q.orden_id from pagos q where q.organizacion_id = ${organizacionId}
                        and (q.empleado_cobra_id = ${deEmpleadoId} or q.empleado_atiende_id = ${deEmpleadoId})))`;

/** Las que podrían salir: de quién, de cuándo y de qué caja. Lo que se busca se ve después, sobre éstas. */
function candidatas(que: QueVentas) {
  const { organizacionId, dia, cajaId, cuentaId } = que;
  const enEseDia =
    dia === null
      ? sql`true`
      : sql`(${enElDia(que, dia.fecha, sql`o.cerrada_en`)} or o.cerrada_en is null and ${dia.esHoy}::boolean)`;
  const deEsaCaja =
    cajaId === null
      ? sql`true`
      : sql`(o.sesion_caja_id = ${cajaId}
             or o.id in (select q.orden_id from pagos q where q.sesion_caja_id = ${cajaId}))`;
  return sql`
    select o.id, o.serie, o.folio, o.estado, o.mesa_id, o.union_id, o.numero_pedido, o.telefono_pedido as telefono,
           coalesce(o.nombre_pedido, o.cliente_nombre) as cliente, o.empleado_atiende_id, o.empleado_cobra_id,
           o.cerrada_en, o.updated_at, o.total_centavos
      from ordenes o
     where o.organizacion_id = ${organizacionId} and o.sucursal_id = ${que.sucursalId}
       and o.estado in ('confirmada', 'en_preparacion', 'lista', 'cuenta_solicitada', 'parcialmente_pagada',
                        'pagada', 'parcialmente_reembolsada', 'reembolsada', 'cancelada')
       and exists (select 1 from orden_lineas l where l.orden_id = o.id
                    and (l.anulada_en is null or o.estado = 'cancelada'))
       and ${enEseDia} and ${suyas(que)} and ${deEsaCaja}
       and ${cuentaId === undefined ? sql`true` : sql`o.id = ${cuentaId}`}`;
}

/** Lo que se regresó ese día, de ventas de cualquiera: es lo que restan el corte y el reporte. Sólo del día entero. */
function regresadoEseDia(que: QueVentas) {
  const { dia, busca } = que;
  const esElDiaEntero =
    que.estado === null && que.cajaId === null && que.cuentaId === undefined && busca.lugar === null && busca.pedazos.length === 0;
  if (dia === null || !esElDiaEntero) return sql`null`;
  return sql`(
    select json_build_object('consumoCentavos', coalesce(sum(d.monto_centavos - d.propina_centavos), 0)::bigint,
                             'propinaCentavos', coalesce(sum(d.propina_centavos), 0)::bigint)
      from devoluciones d join ordenes o on o.id = d.orden_id and ${yaCobrada}
     where o.organizacion_id = ${que.organizacionId} and o.sucursal_id = ${que.sucursalId}
       and o.estado in ('pagada', 'parcialmente_reembolsada', 'reembolsada')
       and ${enElDia(que, dia.fecha, sql`d.created_at`)} and ${suyas(que)})`;
}

/** Lo que entró y lo que se regresó se suma de un jalón para todas: de una en una, un año entero tarda segundos. */
const CON_SU_DINERO = sql`
  pagado as (
    select o.id, sum(q.monto_centavos)::bigint as monto, sum(q.propina_centavos)::bigint as propina,
           array_remove(array[${sql.join(
             FORMAS.map((forma) => sql`case when bool_or(q.metodo = ${forma}) then ${forma}::text end`),
           )}], null) as metodos
      from candidatas o join pagos q on q.orden_id = o.id
     where (q.estado = 'confirmado' or o.cerrada_en is not null)
       -- Lo que se quitó mientras se seguía cobrando no es de la venta: se volvió a cobrar.
       and not exists (select 1 from devoluciones d where d.pago_id = q.id and not ${yaCobrada})
     group by o.id
  ),
  regresado as (
    select o.id, sum(d.monto_centavos - d.propina_centavos)::bigint as monto, sum(d.propina_centavos)::bigint as propina
      from candidatas o join devoluciones d on d.orden_id = o.id and ${yaCobrada}
     group by o.id
  ),
  ventas as (
    select o.id, o.serie, o.folio, o.cliente, o.telefono, m.nombre as mesa_nombre,
           case when o.mesa_id is null then '{}'::int[]
                -- Primero la suya y luego las que hoy están unidas a ella.
                when m.orden_activa_id = o.id then array(
                  select u.numero::int from mesas u
                   where u.organizacion_id = m.organizacion_id and u.activa and coalesce(u.unida_a_mesa_id, u.id) = m.id
                   order by u.id <> m.id, u.numero)
                -- Cobrada: las que seguían unidas al cobrarla.
                else array(
                  select u.numero::int from mesas u
                   where u.id = m.id or u.id in (
                     select x.mesa_id from uniones_mesa n join union_mesa_miembros x on x.union_id = n.id
                      where n.id = o.union_id and coalesce(n.cerrada_en, 'infinity') >= coalesce(o.cerrada_en, o.updated_at))
                   order by u.id <> m.id, u.numero) end as mesas,
           case when o.mesa_id is null then o.numero_pedido end as pedido,
           o.empleado_atiende_id as atiende_id, o.empleado_cobra_id as cobro_id,
           coalesce(o.cerrada_en, o.updated_at) as cuando,
           case when o.estado = 'cancelada' then 'cancelada'
                when o.estado = 'reembolsada' then 'devuelta'
                when o.estado not in ('pagada', 'parcialmente_reembolsada') then 'abierta'
                when r.id is not null then 'parte'
                else 'cobrada' end as estado,
           o.total_centavos as total, coalesce(g.monto, 0) + ${ANTICIPO_POR_USAR} as pagado, coalesce(g.propina, 0) as propina,
           coalesce(g.metodos, '{}') as metodos, coalesce(r.monto, 0) as devuelto,
           coalesce(r.propina, 0) as propina_devuelta
      from candidatas o
      left join mesas m on m.id = o.mesa_id
      left join pagado g on g.id = o.id
      left join regresado r on r.id = o.id
  )`;

/** Una página, con una de más si hay otra después, y lo que suman todas. */
export async function leerVentas(tx: Transaccion, que: QueVentas): Promise<VentasLeidas> {
  const { organizacionId, busca, estado, despuesDe } = que;
  const coincidencias = [
    ...(busca.lugar === null ? [] : [enEseLugar(busca.lugar)]),
    ...busca.pedazos.map((pedazo) => enQueCoincide(organizacionId, pedazo)),
  ];
  const por = coincidencias.length === 0 ? sql`'{}'::int[]` : sql`array[${sql.join(coincidencias)}]::int[]`;
  const buscados = busca.pedazos.flatMap((pedazo) => (pedazo.que === 'texto' ? pedazo.texto : []));
  const loBuscado =
    buscados.length === 0
      ? sql`false`
      : sql`(${sql.join(buscados.map((texto) => empieza(sql`l.producto_nombre`, texto)), sql` or `)})`;
  const { rows } = await sql<{ ventas: readonly FilaDeVenta[]; suma: SumaLeida }>`
    with candidatas as materialized (${candidatas(que)}),
    nombres as materialized (
      select distinct l.producto_nombre as nombre from orden_lineas l where l.organizacion_id = ${organizacionId}
    ),
    ${CON_SU_DINERO},
    vistas as materialized (select v.*, ${por} as por from ventas v),
    halladas as materialized (
      select c.*, case when c.estado = 'abierta' then greatest(c.total - c.pagado, 0) else 0 end as falta,
             -- Primero en lo que más importa coincidir; entre iguales, las abiertas.
             2 * coalesce((select min(p) from unnest(c.por) p), 0)
               + case when c.estado = 'abierta' then 0 else 1 end as grupo
        from vistas c
       where array_position(c.por, null) is null
    ),
    pedidas as (select * from halladas h where ${estado}::text is null or h.estado = ${estado})
    select
      (select json_build_object(
         'cobradoCentavos', coalesce(sum(p.total) filter (where p.estado not in ('abierta', 'cancelada')), 0)::bigint,
         'propinaCentavos', coalesce(sum(p.propina) filter (where p.estado not in ('abierta', 'cancelada')), 0)::bigint,
         'devueltoCentavos', coalesce(sum(p.devuelto), 0)::bigint,
         'propinaDevueltaCentavos', coalesce(sum(p.propina_devuelta), 0)::bigint,
         'porCobrarCentavos', coalesce(sum(p.falta), 0)::bigint,
         'regresadoEseDia', ${regresadoEseDia(que)},
         'porEstado', (select coalesce(json_object_agg(e.estado, e.cuantas), '{}')
                         from (select h.estado, count(*) as cuantas from halladas h group by h.estado) e))
         from pedidas p) as suma,
      (select coalesce(json_agg(json_build_object(
         'cuentaId', p.id, 'serie', p.serie,
         'folio', case when p.estado <> 'abierta' then p.folio::text end,
         'estado', p.estado,
         'mesas', to_json(p.mesas),
         'paraLlevar', case when p.pedido is not null
           then json_build_object('numero', p.pedido, 'nombre', p.cliente) end,
         'cuando', to_char(p.cuando at time zone 'UTC', ${EN_ISO}),
         'atiende', (select x.nombre from empleos e join personas x on x.id = e.persona_id where e.id = p.atiende_id),
         'cobro', case when p.estado <> 'abierta' then
           (select x.nombre from empleos e join personas x on x.id = e.persona_id where e.id = p.cobro_id) end,
         'totalCentavos', p.total, 'propinaCentavos', p.propina, 'faltaCentavos', p.falta,
         'devueltoCentavos', p.devuelto, 'propinaDevueltaCentavos', p.propina_devuelta,
         'metodos', to_json(p.metodos),
         'platillos', (select coalesce(json_agg(json_build_object('nombre', l.producto_nombre, 'cantidad', l.cantidad)
                                                order by ${loBuscado} desc, l.orden_visual, l.created_at, l.id), '[]')
                         from orden_lineas l
                        where l.orden_id = p.id and (l.anulada_en is null or p.estado = 'cancelada')),
         'por', to_json(p.por), 'grupo', p.grupo) order by p.grupo, p.cuando desc, p.id), '[]')
         from (select * from pedidas h
                where ${despuesDe === null}::boolean
                   or h.grupo > ${despuesDe?.grupo ?? 0}
                   or (h.grupo = ${despuesDe?.grupo ?? 0}
                       and (h.cuando < ${despuesDe?.cuando ?? null}::timestamptz
                            or (h.cuando = ${despuesDe?.cuando ?? null}::timestamptz
                                and h.id > ${despuesDe?.cuentaId ?? null}::uuid)))
                order by h.grupo, h.cuando desc, h.id
                limit ${que.cuantas + 1}) p) as ventas
  `.execute(tx);
  const [fila] = rows;
  if (fila === undefined) throw new Error('No se pudieron leer las ventas.');
  return {
    suma: fila.suma,
    ventas: fila.ventas.map(({ por: enQue, ...venta }) => ({
      ...venta,
      coincide: COINCIDE_POR.filter((_, lugar) => enQue.includes(lugar)),
    })),
  };
}
