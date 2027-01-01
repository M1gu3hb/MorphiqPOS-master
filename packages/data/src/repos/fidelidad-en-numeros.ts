import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Lo que ve gerencia de las tarjetas: todo lo que pasó, y cómo va el programa. */

export interface RenglonGuardado {
  readonly id: string;
  readonly orden: bigint;
  readonly cuando: Date;
  readonly que: string;
  readonly de: string;
  readonly cuanto: number;
  readonly tarjeta: string;
  readonly nombre: string | null;
  readonly cuentaId: string | null;
  readonly premio: string | null;
  readonly motivo: string | null;
  readonly como: string | null;
  readonly quien: string | null;
  readonly autorizo: string | null;
}

/** De lo último a lo primero. `sucursalId` nula: de todo el negocio. */
export async function leerRegistro(
  tx: Transaccion,
  organizacionId: string,
  { sucursalId, antesDe, cuantos }: {
    readonly sucursalId: string | null;
    readonly antesDe: bigint | null;
    readonly cuantos: number;
  },
): Promise<readonly RenglonGuardado[]> {
  const { rows } = await sql<RenglonGuardado>`
    select m.id, m.orden, m.created_at as cuando, m.que, m.de, m.cuanto, m.tarjeta_id as tarjeta, t.nombre,
           m.cuenta_id as "cuentaId", coalesce(m.premio, c.premio) ->> 'nombre' as premio, m.motivo, m.como,
           p.nombre as quien, pa.nombre as autorizo
      from fidelidad_movimientos m
      join fidelidad_tarjetas t on t.id = m.tarjeta_id
      -- Un premio que volvió dice cuál era.
      left join fidelidad_movimientos c on c.id = m.sobre_id and c.que = 'canje' and m.que in ('regresa', 'deshace')
      left join empleos e on e.id = m.empleado_id
      left join personas p on p.id = e.persona_id
      left join empleos ea on ea.id = m.autoriza_id
      left join personas pa on pa.id = ea.persona_id
     where m.organizacion_id = ${organizacionId}
       and (${sucursalId}::uuid is null or m.sucursal_id = ${sucursalId})
       and (${antesDe}::bigint is null or m.orden < ${antesDe})
       -- La que se llenó va con el premio que ganó, y lo que se revirtió junto con otro no dice nada más.
       and m.que <> 'llena' and not (m.que in ('regresa', 'deshace') and m.id <> m.grupo_id)
     order by m.orden desc
     limit ${cuantos}
  `.execute(tx);
  return rows;
}

const VIVO = sql`not exists (select 1 from fidelidad_movimientos x
                             where x.sobre_id = m.id and x.que in ('regresa', 'deshace'))`;

export interface EnNumeros {
  readonly tarjetas: number;
  readonly nuevas: number;
  readonly volvieron: number;
  readonly canjes: number;
  readonly regalado: bigint;
  readonly consumido: bigint;
  /** Visitas por semana, contando desde hoy: la 0 es la de los últimos siete días. */
  readonly semanas: Readonly<Record<string, number>>;
}

export async function leerNumeros(
  tx: Transaccion,
  organizacionId: string,
  { sucursalId, ahora, desde }: { readonly sucursalId: string | null; readonly ahora: Date; readonly desde: Date },
): Promise<EnNumeros> {
  const { rows } = await sql<EnNumeros>`
    with vivos as (
      select m.* from fidelidad_movimientos m
       where m.organizacion_id = ${organizacionId} and m.que in ('visita', 'puntos', 'canje')
         and (${sucursalId}::uuid is null or m.sucursal_id = ${sucursalId}) and ${VIVO}
    ), vino as (select * from vivos where que <> 'canje'),
    semana as (
      select floor(extract(epoch from (${ahora}::timestamptz - created_at)) / 604800)::int as hace, count(*)::int as cuantas
        from vino where created_at > ${ahora}::timestamptz - interval '56 days' group by 1
    )
    select (select count(*)::int from fidelidad_tarjetas
             where organizacion_id = ${organizacionId} and borrada_en is null) as tarjetas,
           (select count(*)::int from fidelidad_tarjetas
             where organizacion_id = ${organizacionId} and borrada_en is null and created_at >= ${desde}) as nuevas,
           (select count(*)::int from (select 1 from vino join fidelidad_tarjetas t on t.id = vino.tarjeta_id and t.borrada_en is null
                                         group by vino.tarjeta_id having count(*) > 1) v) as volvieron,
           (select count(*)::int from vivos where que = 'canje') as canjes,
           (select coalesce(sum((premio ->> 'costo')::bigint), 0)::bigint from vivos where que = 'canje') as regalado,
           (select coalesce(sum(consumo_centavos), 0)::bigint from vino) as consumido,
           (select coalesce(jsonb_object_agg(hace, cuantas), '{}') from semana) as semanas
  `.execute(tx);
  const [fila] = rows;
  if (fila === undefined) throw new Error('La consulta de las tarjetas no contestó.');
  return fila;
}

/** Cada tarjeta que tiene algo juntado: cuánto, y cuándo vino por última vez. */
export async function conSaldo(
  tx: Transaccion,
  organizacionId: string,
  de: string,
): Promise<readonly { readonly saldo: number; readonly ultima: Date }[]> {
  const { rows } = await sql<{ saldo: number; ultima: Date }>`
    select (sum(m.cuanto) filter (where m.de = ${de}))::int as saldo,
           max(m.created_at) filter (where m.que in ('visita', 'puntos', 'mano', 'canje') and ${VIVO}) as ultima
      from fidelidad_movimientos m
      join fidelidad_tarjetas t on t.id = m.tarjeta_id and t.borrada_en is null
     where m.organizacion_id = ${organizacionId}
     group by m.tarjeta_id
    having sum(m.cuanto) filter (where m.de = ${de}) > 0
  `.execute(tx);
  return rows;
}

export interface PorRevisar {
  readonly que: 'misma-tarjeta' | 'con-ticket' | 'a-mano' | 'con-pin';
  readonly quien: string;
  readonly tarjeta: string | null;
  readonly veces: number;
}

/** Que venga seguido y se le cobre a su nombre es lo normal: tiene que repetirse mucho más para llamar la atención. */
const SI_SUMO_SOLA = 3;

/** Lo que se repite demasiado desde ese día. */
export async function leerPorRevisar(
  tx: Transaccion,
  organizacionId: string,
  { sucursalId, desde, veces }: { readonly sucursalId: string | null; readonly desde: Date; readonly veces: number },
): Promise<readonly PorRevisar[]> {
  const { rows } = await sql<PorRevisar>`
    with recientes as (
      select case when m.que = 'mano' then 'a-mano' when m.que = 'canje' then 'con-pin' else 'misma-tarjeta' end as que,
             m.empleado_id, case when m.que in ('visita', 'puntos') then t.nombre end as nombre,
             case when m.que in ('visita', 'puntos') then m.tarjeta_id end as tarjeta_id, false as con_ticket,
             m.como is null and m.que in ('visita', 'puntos') as sola
        from fidelidad_movimientos m
        join fidelidad_tarjetas t on t.id = m.tarjeta_id
       where m.organizacion_id = ${organizacionId} and m.created_at >= ${desde} and m.empleado_id is not null
         and (${sucursalId}::uuid is null or m.sucursal_id = ${sucursalId}) and ${VIVO}
         -- Sin el código del cliente enfrente.
         and (m.que = 'mano' or (m.que in ('visita', 'puntos') and (m.como = 'telefono' or m.como is null))
              or (m.que = 'canje' and m.autoriza_id is not null))
      union all
      -- Con ticket suma el cliente: cuenta para quien sacó su código.
      select 'misma-tarjeta', s.empleado_id, t.nombre, m.tarjeta_id, true, false
        from fidelidad_movimientos m
        join fidelidad_tarjetas t on t.id = m.tarjeta_id
        join fidelidad_pases s on s.cuenta_id = m.cuenta_id
       where m.organizacion_id = ${organizacionId} and m.created_at >= ${desde} and m.como = 'ticket'
         and (${sucursalId}::uuid is null or m.sucursal_id = ${sucursalId}) and ${VIVO}
    )
    select case when bool_and(r.con_ticket) then 'con-ticket' else r.que end as que,
           p.nombre as quien, r.nombre as tarjeta, count(*)::int as veces
      from recientes r
      join empleos e on e.id = r.empleado_id
      join personas p on p.id = e.persona_id
     group by r.que, r.empleado_id, p.nombre, r.tarjeta_id, r.nombre, r.sola
    having count(*) >= ${veces} * case when r.sola then ${SI_SUMO_SOLA}::int else 1 end
     order by veces desc, 1, p.nombre
  `.execute(tx);
  return rows;
}
