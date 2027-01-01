import type { FormaDePago } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { ANTICIPO_POR_USAR } from './anticipos.ts';
import { saleEn, sinCobrar, yaCobrada } from './cajas.ts';

/** Lo que se lee sólo al hacer un corte: qué sigue abierto y qué bajó, uno por uno. */

interface Donde {
  readonly organizacionId: string;
  readonly sucursalId: string;
}

export interface CuentaPorCobrar {
  readonly cuentaId: string;
  /** Vacío si es para llevar. */
  readonly mesas: readonly number[];
  readonly numeroParaLlevar: number | null;
  readonly nombre: string | null;
  readonly atiende: string | null;
  readonly desde: Date;
  readonly faltaCentavos: bigint;
}

/** Las mismas cuentas que detienen el cierre de la última caja. */
export async function cuentasPorCobrar(
  tx: Transaccion,
  { organizacionId, sucursalId }: Donde,
): Promise<readonly CuentaPorCobrar[]> {
  const lugares = await sinCobrar(tx, organizacionId, sucursalId);
  const ids = [...new Set(lugares.map((uno) => uno.cuentaId))];
  if (ids.length === 0) return [];
  const { rows } = await sql<Omit<CuentaPorCobrar, 'mesas' | 'numeroParaLlevar'>>`
    select o.id as "cuentaId", o.nombre_pedido as nombre, n.nombre as atiende, o.created_at as desde,
           greatest(0, o.total_centavos - ${ANTICIPO_POR_USAR} - coalesce((
             select sum(p.monto_centavos) from pagos p
              where p.organizacion_id = o.organizacion_id and p.orden_id = o.id and p.estado = 'confirmado'
                and not exists (select 1 from devoluciones d where d.pago_id = p.id)), 0))::bigint
             as "faltaCentavos"
      from ordenes o
      left join empleos e on e.id = o.empleado_atiende_id
      left join personas n on n.id = e.persona_id
     where o.organizacion_id = ${organizacionId} and o.id = any(${ids}::uuid[])
  `.execute(tx);
  // La cuenta sólo está en la mesa principal: las unidas a ella se buscan aparte.
  const { rows: mesas } = await sql<{ cuentaId: string; numero: number }>`
    select p.orden_activa_id as "cuentaId", m.numero
      from mesas m join mesas p on p.id = coalesce(m.unida_a_mesa_id, m.id)
     where p.organizacion_id = ${organizacionId} and p.orden_activa_id = any(${ids}::uuid[])
     order by m.numero
  `.execute(tx);
  const deCuenta = new Map(rows.map((una) => [una.cuentaId, una]));
  return ids.flatMap((cuentaId) => {
    const cuenta = deCuenta.get(cuentaId);
    if (cuenta === undefined) return [];
    const paraLlevar = lugares.find((uno) => uno.cuentaId === cuentaId && !uno.esMesa);
    return [
      {
        ...cuenta,
        mesas: mesas.filter((una) => una.cuentaId === cuentaId).map((una) => una.numero),
        numeroParaLlevar: paraLlevar?.numero ?? null,
      },
    ];
  });
}

export interface CobroSinAplicar {
  /** La clave con que se intentó: si entra después con la misma, ya no falta. */
  readonly intentoId: string;
  readonly cuentaId: string;
  readonly serie: string;
  readonly folio: bigint | null;
  readonly mesa: number | null;
  readonly desde: Date;
  readonly pagos: readonly {
    readonly metodo: FormaDePago;
    readonly montoCentavos: number;
    readonly propinaCentavos?: number;
    readonly referencia?: string;
  }[];
}

/**
 * Lo que la terminal o el banco ya cobraron y la cuenta no tomó, desde esa fecha. Uno por intento, el último. Las
 * claves atendidas se guardan 90 días: antes de eso no hay que preguntar.
 */
export async function cobrosSinAplicar(
  tx: Transaccion,
  { organizacionId, sucursalId }: Donde,
  desde: Date,
): Promise<readonly CobroSinAplicar[]> {
  const { rows } = await sql<CobroSinAplicar>`
    select * from (
      select distinct on (a.payload->>'intento') a.payload->>'intento' as "intentoId",
             o.id as "cuentaId", o.serie, o.folio, m.numero as mesa, a.created_at as desde,
             a.payload->'cobradoSinAplicar' as pagos
        from auditoria a
        join ordenes o on o.organizacion_id = a.organizacion_id and o.id = a.entidad_id
        left join mesas m on m.id = o.mesa_id
       where a.organizacion_id = ${organizacionId} and a.accion = 'cuenta.cobrar'
         and a.created_at >= ${desde} and o.sucursal_id = ${sucursalId}
         and jsonb_typeof(a.payload->'cobradoSinAplicar') = 'array' and a.payload->>'intento' is not null
         and not exists (
           select 1 from comandos_ejecutados c
            where c.organizacion_id = a.organizacion_id and c.comando = a.accion
              and c.idempotency_key::text = a.payload->>'intento' and c.completado_en is not null)
         and not exists (
           select 1 from auditoria b
            where b.organizacion_id = a.organizacion_id and b.accion = 'caja.arreglar_terminal'
              and b.payload->>'intento' = a.payload->>'intento')
       order by a.payload->>'intento', a.id desc) v
     order by desde, "intentoId"
  `.execute(tx);
  return rows;
}

export interface TarjetaDeLaTerminal {
  readonly cuentaId: string;
  readonly serie: string;
  readonly folio: bigint | null;
  readonly mesa: number | null;
  readonly hora: Date;
  /** Nulo si ya no se sabe quién. */
  readonly quienId: string | null;
  readonly quien: string | null;
  readonly centavos: bigint;
  readonly referencia: string;
  /** La caja que terminó de cobrar esa cuenta. */
  readonly cajaId: string | null;
}

/**
 * Lo que se anotó de las tarjetas que se mandaron a la terminal, desde esa fecha. `no_paso`: las que alguien firmó que no.
 * `pendientes`: las que nadie ha dicho si pasaron, ni con un cobro ni con esa firma. Una por referencia, la primera vez.
 */
export async function tarjetasDeLaTerminal(
  tx: Transaccion,
  { organizacionId, sucursalId }: Donde,
  cuales: 'no_paso' | 'pendientes',
  desde: Date,
): Promise<readonly TarjetaDeLaTerminal[]> {
  const accion = cuales === 'no_paso' ? 'cuenta.tarjeta_no_paso' : 'cuenta.tarjeta_en_terminal';
  // La de un cobro hecho va en su entrada; si no entró a la cuenta, en lo que quedó por aclarar.
  const siguePendiente = sql`not exists (
    select 1 from auditoria b
     where b.organizacion_id = a.organizacion_id and b.entidad = 'orden' and b.entidad_id = a.entidad_id
       and ((b.accion = 'cuenta.tarjeta_no_paso' and b.payload->>'resultado' = 'ok'
             and b.payload->>'referencia' = a.payload->>'referencia')
         or (b.accion = 'cuenta.cobrar' and (
             b.payload->'entrada'->'pagos' @> jsonb_build_array(jsonb_build_object('referencia', a.payload->'referencia'))
             or b.payload->'cobradoSinAplicar' @> jsonb_build_array(jsonb_build_object('referencia', a.payload->'referencia'))))))`;
  const { rows } = await sql<TarjetaDeLaTerminal>`
    select * from (
      select distinct on (o.id, a.payload->>'referencia') o.id as "cuentaId", o.serie, o.folio, m.numero as mesa,
             coalesce((a.payload->>'hora')::timestamptz, a.created_at) as hora, e.id as "quienId", n.nombre as quien,
             (a.payload->>'montoCentavos')::bigint as centavos, a.payload->>'referencia' as referencia,
             o.sesion_caja_id as "cajaId"
        from auditoria a
        join ordenes o on o.organizacion_id = a.organizacion_id and o.id = a.entidad_id
        left join mesas m on m.id = o.mesa_id
        left join empleos e on e.organizacion_id = a.organizacion_id and e.id::text = a.payload->>'empleoId'
        left join personas n on n.id = e.persona_id
       where a.organizacion_id = ${organizacionId} and a.accion = ${accion} and a.payload->>'resultado' = 'ok'
         and a.created_at >= ${desde} and o.sucursal_id = ${sucursalId}
         and ${cuales === 'no_paso' ? sql`true` : siguePendiente}
       order by o.id, a.payload->>'referencia', a.id) v
     order by v.hora desc, v."cuentaId", v.referencia
  `.execute(tx);
  return rows;
}

export interface DetalleDeCancelado {
  readonly renglonId: string;
  readonly cuentaId: string;
  readonly serie: string;
  readonly folio: bigint | null;
  readonly mesa: number | null;
  readonly platillo: string;
  readonly motivo: string | null;
  readonly cancelo: string | null;
  readonly autorizo: string | null;
}

/** De cada renglón cancelado, qué era, quién lo canceló y quién lo autorizó. */
export async function detalleDeCancelados(
  tx: Transaccion,
  organizacionId: string,
  renglones: readonly string[],
): Promise<ReadonlyMap<string, DetalleDeCancelado>> {
  if (renglones.length === 0) return new Map();
  const { rows } = await sql<DetalleDeCancelado>`
    select l.id as "renglonId", o.id as "cuentaId", o.serie, o.folio, m.numero as mesa,
           l.producto_nombre as platillo, l.motivo_anulacion as motivo,
           coalesce(nc.nombre, na.nombre) as cancelo,
           case when v.empleado_id <> l.empleado_anula_id then na.nombre end as autorizo
      from orden_lineas l
      join ordenes o on o.id = l.orden_id
      left join mesas m on m.id = o.mesa_id
      left join lateral (
        select mc.empleado_id from movimientos_cuenta mc
         where mc.organizacion_id = l.organizacion_id and mc.tipo = 'anulacion_linea'
           and mc.lineas @> jsonb_build_array(jsonb_build_object('renglon_id', l.id))
         order by mc.created_at desc limit 1) v on true
      left join empleos ec on ec.id = v.empleado_id
      left join personas nc on nc.id = ec.persona_id
      left join empleos ea on ea.id = l.empleado_anula_id
      left join personas na on na.id = ea.persona_id
     where l.organizacion_id = ${organizacionId} and l.id = any(${[...renglones]}::uuid[])
  `.execute(tx);
  return new Map(rows.map((uno) => [uno.renglonId, uno]));
}

export interface DescuentoGuardado {
  readonly cuentaId: string;
  readonly serie: string;
  readonly folio: bigint | null;
  readonly mesa: number | null;
  readonly hora: Date;
  readonly como: 'porcentaje' | 'monto' | 'cortesia';
  readonly puntosBase: number | null;
  readonly platillo: string | null;
  readonly motivo: string | null;
  readonly pidio: string | null;
  readonly autorizo: string | null;
  readonly centavos: bigint;
}

/**
 * Los descuentos y las cortesías de las cuentas que se terminaron de cobrar en una caja. Si el ticket se canceló
 * desde ella misma, ya no cuenta; si se canceló desde otra, este corte no cambia. Los del motor viejo no dicen de
 * qué eran: salen como un monto.
 */
export async function descuentosDe(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
): Promise<readonly DescuentoGuardado[]> {
  const { rows } = await sql<DescuentoGuardado>`
    with cuentas as (
      select o.*, m.numero as mesa, coalesce(o.cerrada_en, o.updated_at) as hora
        from ordenes o left join mesas m on m.id = o.mesa_id
       where o.organizacion_id = ${organizacionId} and o.sesion_caja_id = ${cajaId}
         and o.estado in ('pagada', 'reembolsada')
         and not (o.estado = 'reembolsada' and exists (
           select 1 from devoluciones d
            where d.orden_id = o.id and ${saleEn(cajaId)} and ${yaCobrada}))
         -- La de $0 no devuelve dinero: se sabe por cuándo se canceló.
         and not (o.estado = 'reembolsada' and not exists (select 1 from devoluciones d where d.orden_id = o.id)
           and o.updated_at <= coalesce((select c.cerrada_en from sesiones_caja c where c.id = ${cajaId}), 'infinity'))),
    cortesias as (
      select l.* from orden_lineas l join cuentas o on o.id = l.orden_id
       where l.cortesia_motivo is not null and l.anulada_en is null),
    todos as (
      select o.id as "cuentaId", o.serie, o.folio, o.mesa, o.hora,
             coalesce(o.descuento_tipo, 'monto') as como,
             case when o.descuento_tipo = 'porcentaje' then o.descuento_valor::int end as "puntosBase",
             null as platillo, o.descuento_motivo as motivo, o.descuento_pide_id as pide,
             o.descuento_autoriza_id as autoriza,
             o.descuento_centavos - coalesce((select sum(c.descuento_centavos) from cortesias c
                                               where c.orden_id = o.id), 0)::bigint as centavos
        from cuentas o
      union all
      select o.id, o.serie, o.folio, o.mesa, o.hora, 'cortesia', null, c.producto_nombre, c.cortesia_motivo,
             null, c.cortesia_autoriza_id, c.descuento_centavos
        from cortesias c join cuentas o on o.id = c.orden_id)
    select t."cuentaId", t.serie, t.folio, t.mesa, t.hora, t.como, t."puntosBase", t.platillo, t.motivo,
           np.nombre as pidio, case when t.autoriza is distinct from t.pide then na.nombre end as autorizo, t.centavos
      from todos t
      left join empleos ep on ep.id = t.pide
      left join personas np on np.id = ep.persona_id
      left join empleos ea on ea.id = t.autoriza
      left join personas na on na.id = ea.persona_id
     where t.centavos > 0
     order by t.hora desc, t."cuentaId", t.como = 'cortesia', t.platillo
  `.execute(tx);
  return rows;
}
