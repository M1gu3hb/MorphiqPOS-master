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

interface Donde {
  readonly organizacionId: string;
  readonly sucursalId: string;
}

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

/** Lo que ya se entregó de cada pago. `cuales` los escoge, como `q`. Lo que se deshizo no cuenta. */
export const apuntado = (cuales: RawBuilder<unknown>) => sql`(
  select e.pago_id, sum(e.monto_centavos) as monto
    from propinas_entregadas e join pagos q on q.id = e.pago_id
   where ${cuales}
     and not exists (select 1 from movimientos_caja d where d.deshace_id = e.movimiento_id)
   group by e.pago_id)`;

/** Las propinas que se le deben al equipo, enteras o en parte: cobradas, sin liquidar y sin devolver. */
const pendientes = ({ organizacionId, sucursalId }: Donde) => sql`
  select p.id, p.created_at, p.propina_centavos as propina,
         p.propina_centavos - coalesce(a.monto, 0) as falta
    from pagos p
    join ordenes o on o.id = p.orden_id
    left join ${apuntado(sql`
      q.organizacion_id = ${organizacionId} and q.propina_centavos > 0 and q.propina_entregada_en is null
    `)} a on a.pago_id = p.id
   where p.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId}
     and p.estado = 'confirmado' and p.propina_centavos > 0 and p.propina_entregada_en is null
     and o.propina_liquidacion_id is null
     and not exists (select 1 from devoluciones d where d.pago_id = p.id)`;

/** Lo que el viejo entregó sin decir de qué cuenta y todavía no se apunta, y hasta cuándo lo hizo. */
async function delViejo(tx: Transaccion, { organizacionId, sucursalId }: Donde) {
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

interface Entrega {
  readonly montoCentavos: bigint;
  /** Nulo si la entregó el motor viejo. */
  readonly movimientoId: string | null;
  /** De las que se cobraron hasta ese momento. Nulo: de todas. */
  readonly hasta: Date | null;
  readonly ahora: Date;
}

/** Apunta una entrega a los pagos de donde salió, empezando por el más viejo. */
async function apuntar(tx: Transaccion, donde: Donde, entrega: Entrega): Promise<void> {
  const { montoCentavos, movimientoId, hasta, ahora } = entrega;
  await sql`
    with en_fila as (
      select id, falta, ${montoCentavos}::bigint - coalesce(sum(falta) over (
               order by created_at, id rows between unbounded preceding and 1 preceding), 0) as queda
        from (${pendientes(donde)}) v
       where falta > 0 and (${hasta}::timestamptz is null or created_at <= ${hasta}::timestamptz)
    ), apuntadas as (
      insert into propinas_entregadas (organizacion_id, pago_id, movimiento_id, monto_centavos, creada_en)
      select ${donde.organizacionId}::uuid, id, ${movimientoId}::uuid, least(falta, queda),
             ${ahora}::timestamptz
        from en_fila where queda > 0
    )
    update pagos p set propina_entregada_en = ${ahora}::timestamptz
      from en_fila f where p.id = f.id and f.queda >= f.falta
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

async function apuntarLasDelViejo(tx: Transaccion, donde: Donde, ahora: Date): Promise<void> {
  const { centavos, hasta } = await delViejo(tx, donde);
  if (centavos <= 0n) return;
  await apuntar(tx, donde, { montoCentavos: centavos, movimientoId: null, hasta, ahora });
}

/** Apunta lo que acaba de salir de la caja. Con las propinas apartadas. */
export async function apuntarEntrega(
  tx: Transaccion,
  donde: Donde,
  entrega: Pick<Entrega, 'montoCentavos' | 'ahora'> & { readonly movimientoId: string },
): Promise<void> {
  await apuntarLasDelViejo(tx, donde, entrega.ahora);
  await apuntar(tx, donde, { ...entrega, hasta: null });
}

/** Cuánta propina de cada pago de una cuenta ya se le entregó al equipo. Con las propinas apartadas. */
export async function yaEntregadas(
  tx: Transaccion,
  donde: Donde,
  cuentaId: string,
  ahora: Date,
): Promise<ReadonlyMap<string, bigint>> {
  await apuntarLasDelViejo(tx, donde, ahora);
  const { rows } = await sql<{ pagoId: string; centavos: bigint }>`
    select p.id as "pagoId",
           (case when o.propina_liquidacion_id is null then coalesce(a.monto, 0)
                 else p.propina_centavos end)::bigint as centavos
      from pagos p
      join ordenes o on o.id = p.orden_id
      left join ${apuntado(sql`
        q.organizacion_id = ${donde.organizacionId} and q.orden_id = ${cuentaId}
      `)} a on a.pago_id = p.id
     where p.organizacion_id = ${donde.organizacionId} and p.orden_id = ${cuentaId}
  `.execute(tx);
  return new Map(rows.map(({ pagoId, centavos }) => [pagoId, centavos]));
}
