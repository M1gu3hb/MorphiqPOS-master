import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/**
 * La propina de una sucursal: cuánta se cobró, cuánta ya se le entregó al equipo y de qué pagos salió.
 *
 * El motor viejo la entrega de dos formas, y ninguna se vuelve a pagar:
 * · La liquida: marca la cuenta (`propina_liquidacion_id`), haya salido del cajón o no. Esa cuenta ya no
 *   suma, y si además anotó la salida en la caja, esa salida no se resta otra vez.
 * · La entrega como deuda con el empleado (`pasivos_terceros`, en negativo) sin decir de qué cuenta era: se
 *   toma de las más viejas. Lo positivo de esa tabla es la deuda, que ya está en los pagos.
 */

export interface Donde {
  readonly organizacionId: string;
  readonly sucursalId: string;
}

/** A quién se le da: a la persona del pago o a cocina. */
export type ParaQuien = 'persona' | 'cocina';

/**
 * Nadie más entrega ni devuelve propina en esa sucursal hasta que esto termine. Es el primer candado: va
 * antes que la cuenta y la caja.
 */
export async function apartarPropinas(
  tx: Transaccion,
  organizacionId: string,
  de: { readonly sucursalId: string } | { readonly cuentaId: string },
): Promise<void> {
  const cual =
    'sucursalId' in de
      ? sql`${de.sucursalId}`
      : sql`(select sucursal_id from ordenes
              where organizacion_id = ${organizacionId} and id = ${de.cuentaId})`;
  await sql`
    select id from sucursales where organizacion_id = ${organizacionId} and id = ${cual}
       for no key update
  `.execute(tx);
}

/** Lo que de una propina del pago `p` es de cocina: hacia abajo. Lo demás es de quien atendía, y siempre suman. */
const parteDeCocina = (propina: RawBuilder<unknown>) => sql<bigint>`(${propina} * coalesce(p.propina_cocina_pct, 0) / 100)`;
export const deCocina = parteDeCocina(sql`p.propina_centavos`);

/** La propina que le quedaba al pago `p` antes de la devolución `d`. */
const quedabaAntes = sql`(p.propina_centavos - coalesce((
  select sum(r.propina_centavos) from devoluciones r
   where r.de_pago_id = p.id and (r.created_at, r.id) < (d.created_at, d.id)), 0)::bigint)`;
/** De la propina que se regresó en `d`, lo que era de cocina: lo que le tocaba antes menos lo que le toca después. */
export const deCocinaEnLaDevolucion = sql<bigint>`(${parteDeCocina(quedabaAntes)}
  - ${parteDeCocina(sql`(${quedabaAntes} - d.propina_centavos)`)})`;
/** De la propina que se regresó en `d`, la que el equipo ya tenía: primero salió la que no. `a` es lo apuntado de `p`. */
export const yaEntregadaEnLaDevolucion = sql<bigint>`(greatest(0, coalesce(a.monto, 0) - ${quedabaAntes} + d.propina_centavos)
  - greatest(0, coalesce(a.monto, 0) - ${quedabaAntes}))`;

/** Lo que se regresó de cada pago sin acabárselo. `cuales` los escoge, como `q`. */
export const regresadoEnParte = (cuales: RawBuilder<unknown>) => sql`(
  select d.de_pago_id as pago_id, sum(d.monto_centavos - d.propina_centavos)::bigint as monto,
         sum(d.propina_centavos)::bigint as propina
    from devoluciones d join pagos q on q.id = d.de_pago_id
   where ${cuales} group by d.de_pago_id)`;
/** La propina que le queda al pago `p`, con lo regresado como `r`. */
export const leQueda = sql`(p.propina_centavos - coalesce(r.propina, 0))`;
/** De ésa, la de cocina: su parte, o lo que ya se le dio si es más. Con lo apuntado como `a`. */
export const deCocinaDeLoQueQueda = sql`least(${leQueda}, greatest(${parteDeCocina(leQueda)}, coalesce(a.a_cocina, 0)))`;

/**
 * Lo que ya se entregó de cada pago, y cuánto de eso se le dio a cocina. `cuales` los escoge, como `q`. Lo que se
 * deshizo no cuenta.
 */
export const apuntado = (cuales: RawBuilder<unknown>) => sql`(
  select e.pago_id, sum(e.monto_centavos)::bigint as monto,
         coalesce(sum(e.monto_centavos) filter (where e.para = 'cocina'), 0)::bigint as a_cocina
    from propinas_entregadas e join pagos q on q.id = e.pago_id
   where ${cuales}
     and not exists (select 1 from movimientos_caja d where d.deshace_id = e.movimiento_id)
   group by e.pago_id)`;

/** Las propinas que se le deben al equipo, enteras o en parte: cobradas, sin liquidar y sin devolver. */
export const pendientes = ({ organizacionId, sucursalId }: Donde) => sql`
  select p.id, p.created_at, p.orden_id, p.metodo, p.empleado_atiende_id as atiende,
         ${leQueda} as propina, ${deCocinaDeLoQueQueda} as de_cocina,
         greatest(0, ${leQueda} - coalesce(a.monto, 0)) as falta, coalesce(a.a_cocina, 0) as a_cocina
    from pagos p
    join ordenes o on o.id = p.orden_id
    left join ${apuntado(sql`
      q.organizacion_id = ${organizacionId} and q.propina_centavos > 0 and q.propina_entregada_en is null
    `)} a on a.pago_id = p.id
    left join ${regresadoEnParte(sql`q.organizacion_id = ${organizacionId}`)} r on r.pago_id = p.id
   where p.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId}
     and p.estado = 'confirmado' and ${leQueda} > 0 and p.propina_entregada_en is null
     and o.propina_liquidacion_id is null
     and not exists (select 1 from devoluciones d where d.pago_id = p.id)`;

/** Lo que el viejo entregó sin decir de qué cuenta y todavía no se apunta, y hasta cuándo lo hizo. */
export async function delViejo(tx: Transaccion, { organizacionId, sucursalId }: Donde) {
  const { rows } = await sql<{ centavos: bigint; hasta: Date | null }>`
    select (coalesce(-sum(v.monto_centavos), 0) - (
             select coalesce(sum(e.monto_centavos), 0)
               from propinas_entregadas e
               join pagos p on p.id = e.pago_id
               join ordenes o on o.id = p.orden_id
              where e.organizacion_id = ${organizacionId} and e.movimiento_id is null
                and o.sucursal_id = ${sucursalId}
           ))::bigint as centavos,
           max(v.created_at) as hasta
      from pasivos_terceros v left join sesiones_caja c on c.id = v.sesion_caja_id
     where v.organizacion_id = ${organizacionId} and v.naturaleza = 'propina_por_entregar'
       and v.monto_centavos < 0 and coalesce(v.sucursal_id, c.sucursal_id) = ${sucursalId}
  `.execute(tx);
  return rows[0] ?? { centavos: 0n, hasta: null };
}

/**
 * De los pagos que todavía deben propina, cuánta se cobró y cuánta de ésa ya se entregó: la resta es lo que se
 * le debe al equipo.
 */
export async function propinaDe(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<{ readonly cobradaCentavos: bigint; readonly entregadaCentavos: bigint }> {
  const donde = { organizacionId, sucursalId };
  const viejo = await delViejo(tx, donde);
  const { rows } = await sql<{ cobrada: bigint; apuntada: bigint; antigua: bigint }>`
    select coalesce(sum(propina), 0)::bigint as cobrada,
           coalesce(sum(propina - falta), 0)::bigint as apuntada,
           coalesce(sum(falta) filter (where created_at <= ${viejo.hasta}::timestamptz), 0)::bigint as antigua
      from (${pendientes(donde)}) v
  `.execute(tx);
  const { cobrada, apuntada, antigua } = rows[0] ?? { cobrada: 0n, apuntada: 0n, antigua: 0n };
  const sinApuntar = viejo.centavos < antigua ? viejo.centavos : antigua;
  return { cobradaCentavos: cobrada, entregadaCentavos: apuntada + sinApuntar };
}

/**
 * De cada propina pendiente `v`, lo que le falta a quien atendía. Lo que salió sin decir a quién cubre primero lo
 * suyo y después lo de cocina.
 */
export const faltaSuya = sql<bigint>`least(v.falta, greatest(0, v.falta - v.de_cocina + v.a_cocina))`;

interface Entrega {
  readonly montoCentavos: bigint;
  /** Nulo si la entregó el motor viejo. */
  readonly movimientoId: string | null;
  /** De las que se cobraron hasta ese momento. Nulo: de todas. */
  readonly hasta: Date | null;
  readonly ahora: Date;
  /** A quién se le dio. Sin esto, salió sin decirlo. */
  readonly a?: { readonly para: 'persona'; readonly empleoId: string } | { readonly para: 'cocina' };
  /** Sólo la de estas cuentas. Sin decirlas, la de todas. */
  readonly cuentas?: readonly string[] | undefined;
}

/** Apunta una entrega a los pagos de donde salió, empezando por el más viejo. */
async function apuntar(tx: Transaccion, donde: Donde, entrega: Entrega): Promise<void> {
  const { montoCentavos, movimientoId, hasta, ahora, a, cuentas } = entrega;
  const suya = a?.para === 'persona' ? a.empleoId : null;
  const parte =
    a === undefined ? sql`v.falta` : a.para === 'cocina' ? sql`v.falta - ${faltaSuya}` : faltaSuya;
  await sql`
    with de_quien as (
      select v.id, v.created_at, v.falta, ${parte} as parte
        from (${pendientes(donde)}) v
       where (${hasta}::timestamptz is null or v.created_at <= ${hasta}::timestamptz)
         and (${suya}::uuid is null or v.atiende = ${suya})
         ${cuentas === undefined ? sql`` : sql`and v.orden_id = any(${cuentas}::uuid[])`}
    ), en_fila as (
      select id, falta, parte, ${montoCentavos}::bigint - coalesce(sum(parte) over (
               order by created_at, id rows between unbounded preceding and 1 preceding), 0) as queda
        from de_quien where parte > 0
    ), apuntadas as (
      insert into propinas_entregadas (organizacion_id, pago_id, movimiento_id, monto_centavos, creada_en, para)
      select ${donde.organizacionId}::uuid, id, ${movimientoId}::uuid, least(parte, queda),
             ${ahora}::timestamptz, ${a?.para ?? null}::text
        from en_fila where queda > 0
    )
    update pagos p set propina_entregada_en = ${ahora}::timestamptz
      from en_fila f where p.id = f.id and least(f.parte, f.queda) = f.falta
  `.execute(tx);
}

/** Se deshizo una entrega: esas propinas se vuelven a deber. Con las propinas apartadas. */
export async function volverADeber(
  tx: Transaccion,
  organizacionId: string,
  movimientoId: string,
): Promise<void> {
  await sql`
    update pagos set propina_entregada_en = null
     where organizacion_id = ${organizacionId}
       and id in (select pago_id from propinas_entregadas where movimiento_id = ${movimientoId})
  `.execute(tx);
}

/** Se deshizo una devolución: la propina que volvió se debe otra vez, aunque ya se hubiera entregado lo que quedaba. */
export async function deberLaQueVolvio(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<void> {
  const suyos = sql`q.organizacion_id = ${organizacionId} and q.orden_id = ${cuentaId}`;
  await sql`
    update pagos g set propina_entregada_en = null
      from pagos p
      left join ${apuntado(suyos)} a on a.pago_id = p.id
      left join ${regresadoEnParte(suyos)} r on r.pago_id = p.id
     where g.id = p.id and p.organizacion_id = ${organizacionId} and p.orden_id = ${cuentaId}
       and p.propina_entregada_en is not null and coalesce(a.monto, 0) < ${leQueda}
  `.execute(tx);
}

export async function apuntarLasDelViejo(tx: Transaccion, donde: Donde, ahora: Date): Promise<void> {
  const { centavos, hasta } = await delViejo(tx, donde);
  if (centavos <= 0n) return;
  await apuntar(tx, donde, { montoCentavos: centavos, movimientoId: null, hasta, ahora });
}

/** Apunta lo que acaba de salir de la caja. Con las propinas apartadas. */
export async function apuntarEntrega(
  tx: Transaccion,
  donde: Donde,
  entrega: Pick<Entrega, 'montoCentavos' | 'ahora' | 'a' | 'cuentas'> & { readonly movimientoId: string },
): Promise<void> {
  await apuntarLasDelViejo(tx, donde, entrega.ahora);
  await apuntar(tx, donde, { ...entrega, hasta: null });
}

/** De la propina que le queda a cada pago de una cuenta, cuánta ya se le entregó al equipo. Con las propinas apartadas. */
export async function yaEntregadas(
  tx: Transaccion,
  donde: Donde,
  cuentaId: string,
  ahora: Date,
): Promise<ReadonlyMap<string, bigint>> {
  await apuntarLasDelViejo(tx, donde, ahora);
  return entregadasDe(tx, donde.organizacionId, cuentaId);
}

/** Lo mismo, sólo leyendo: lo que el viejo entregó sin decir de qué cuenta no se ve hasta que se apunta. */
export async function entregadasDe(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<ReadonlyMap<string, bigint>> {
  const { rows } = await sql<{ pagoId: string; centavos: bigint }>`
    select p.id as "pagoId",
           (case when o.propina_liquidacion_id is null then least(coalesce(a.monto, 0), ${leQueda})
                 else ${leQueda} end)::bigint as centavos
      from pagos p
      join ordenes o on o.id = p.orden_id
      left join ${apuntado(sql`
        q.organizacion_id = ${organizacionId} and q.orden_id = ${cuentaId}
      `)} a on a.pago_id = p.id
      left join ${regresadoEnParte(sql`
        q.organizacion_id = ${organizacionId} and q.orden_id = ${cuentaId}
      `)} r on r.pago_id = p.id
     where p.organizacion_id = ${organizacionId} and p.orden_id = ${cuentaId}
  `.execute(tx);
  return new Map(rows.map(({ pagoId, centavos }) => [pagoId, centavos]));
}
