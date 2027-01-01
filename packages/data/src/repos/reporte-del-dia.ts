import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { cobradas, diaDe, enEsosDias, inicia, type QuePeriodo } from './reporte.ts';

/** Lo que «El día» ve además del reporte: las horas, las mesas y cómo le suele ir. Sale de las mismas ventas. Sólo lee. */

const movido = sql`
  (select o.cerrada_en as cuando, o.total_centavos as monto from cobradas o
   union all select r.created_at, -r.monto from regresado r) m`;

export interface VentaDeLaHora {
  readonly dia: string;
  readonly hora: number;
  readonly ventaCentavos: bigint;
}

/**
 * Lo vendido por hora, menos lo que se devolvió en ella, en el orden del día de trabajo. `comoEl`: sólo los días de la
 * semana de esa fecha.
 */
export async function ventaPorHora(
  tx: Transaccion,
  que: QuePeriodo,
  comoEl?: string,
): Promise<readonly VentaDeLaHora[]> {
  const dia = diaDe(que, sql`m.cuando`);
  const esDeEsos = comoEl === undefined ? sql`true` : sql`extract(isodow from ${dia}) = extract(isodow from ${comoEl}::date)`;
  const { rows } = await sql<VentaDeLaHora>`
    with ${cobradas(que)}
    select to_char(${dia}, 'YYYY-MM-DD') as dia, extract(hour from m.cuando at time zone ${que.zona})::int as hora,
           sum(m.monto)::bigint as "ventaCentavos"
      from ${movido}
     where ${esDeEsos}
     group by 1, 2
     order by 1, min(m.cuando)
  `.execute(tx);
  return rows;
}

/** Lo que se llevaba vendido ese día a la hora de `ahora`. */
export async function ventaAEstaHora(tx: Transaccion, que: QuePeriodo, ahora: Date): Promise<bigint> {
  const { rows } = await sql<{ venta: bigint }>`
    with ${cobradas(que)}
    select coalesce(sum(m.monto), 0)::bigint as venta
      from ${movido}
     where m.cuando <= (((${ahora}::timestamptz at time zone ${que.zona}) - interval '1 day') at time zone ${que.zona})
  `.execute(tx);
  return rows[0]?.venta ?? 0n;
}

/** Cuántas cuentas se cobraron cada día. Los días sin nada no salen. */
export async function cuentasPorDia(tx: Transaccion, que: QuePeriodo): Promise<ReadonlyMap<string, number>> {
  const { rows } = await sql<{ dia: string; cuantas: number }>`
    with ${cobradas(que)}
    select to_char(${diaDe(que, sql`o.cerrada_en`)}, 'YYYY-MM-DD') as dia, count(*)::int as cuantas
      from cobradas o where o.estado <> 'reembolsada' group by 1
  `.execute(tx);
  return new Map(rows.map(({ dia, cuantas }) => [dia, cuantas]));
}

export interface EnMesa {
  readonly cuentas: number;
  readonly personas: number;
  readonly minutos: number | null;
}

/** Lo que se cobró en una mesa: cuántas cuentas, cuánta gente y cuánto duró cada una. */
export async function loDeLasMesas(tx: Transaccion, que: QuePeriodo): Promise<EnMesa> {
  const { rows } = await sql<EnMesa>`
    with ${cobradas(que)}
    select count(*)::int as cuentas, coalesce(sum(o.personas), 0)::int as personas,
           round(avg(extract(epoch from o.cerrada_en - o.created_at)) / 60)::int as minutos
      from cobradas o where o.mesa_id is not null and o.estado <> 'reembolsada'
  `.execute(tx);
  return rows[0] ?? { cuentas: 0, personas: 0, minutos: null };
}

/**
 * Lo que tarda una comanda en llegar a su mesa, en segundos. Nulo si nadie marcó ninguna: las que se dieron por servidas
 * al cobrar no dicen a qué hora llegaron.
 */
export async function deLaComandaALaMesa(tx: Transaccion, que: QuePeriodo): Promise<number | null> {
  const { rows } = await sql<{ segundos: number | null }>`
    select round(avg(extract(epoch from c.entregada_en - c.created_at)))::int as segundos
      from comandas c join ordenes o on o.id = c.orden_id
     where c.organizacion_id = ${que.organizacionId} and c.sucursal_id = ${que.sucursalId}
       and c.estado = 'entregado' and ${enEsosDias(que, sql`c.entregada_en`)}
       and o.mesa_id is not null and (o.cerrada_en is null or c.entregada_en < o.cerrada_en)
  `.execute(tx);
  return rows[0]?.segundos ?? null;
}

export interface HoraDelSalon {
  /** Del lunes, 1, al domingo, 7. */
  readonly dia: number;
  readonly hora: number;
  /** De cada cien mesas, cuántas. */
  readonly lleno: number;
}

export interface SalonLleno {
  /** El primer día en que se cobró una mesa. */
  readonly desde: string;
  readonly horas: readonly HoraDelSalon[];
}

/** Qué tan lleno estuvo el salón a cada hora, en promedio de los días en que hubo servicio. Nulo: no se ha cobrado ninguna mesa. */
export async function salonLleno(tx: Transaccion, que: QuePeriodo): Promise<SalonLleno | null> {
  const local = (cuando: ReturnType<typeof sql>) => sql`(${cuando} at time zone ${que.zona})`;
  const { rows } = await sql<HoraDelSalon & { desde: string }>`
    with estancias as materialized (
      select ${local(sql`greatest(o.created_at, ${inicia(que, que.desde)})`)} as de, ${local(sql`o.cerrada_en`)} as a,
             ${diaDe(que, sql`o.cerrada_en`)} as dia
        from ordenes o
       where o.organizacion_id = ${que.organizacionId} and o.sucursal_id = ${que.sucursalId} and o.mesa_id is not null
         and o.estado in ('pagada', 'parcialmente_reembolsada', 'reembolsada') and ${enEsosDias(que, sql`o.cerrada_en`)}
    ),
    servicio as (select extract(isodow from dia)::int as dia, count(distinct dia) as dias from estancias group by 1),
    ocupado as (
      select extract(isodow from h - ${que.horaCambio}::time::interval)::int as dia, extract(hour from h)::int as hora,
             sum(extract(epoch from least(e.a, h + interval '1 hour') - greatest(e.de, h))) / 3600 as mesas
        from estancias e cross join lateral generate_series(date_trunc('hour', e.de), e.a, interval '1 hour') h
       group by 1, 2
    ),
    hay as (
      select greatest(count(*), 1) as mesas from mesas
       where organizacion_id = ${que.organizacionId} and sucursal_id = ${que.sucursalId} and activa
    )
    select x.dia, x.hora, least(100, round(100 * x.mesas / (s.dias * hay.mesas)))::int as lleno,
           (select to_char(min(dia), 'YYYY-MM-DD') from estancias) as desde
      from ocupado x join servicio s on s.dia = x.dia cross join hay
     order by 1, 2
  `.execute(tx);
  const [primera] = rows;
  if (primera === undefined) return null;
  return { desde: primera.desde, horas: rows.map(({ dia, hora, lleno }) => ({ dia, hora, lleno })).filter(({ lleno }) => lleno > 0) };
}
