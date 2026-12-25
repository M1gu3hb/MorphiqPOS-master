import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** El dinero de las reservas en línea. Todo se cambia con la persona de esa reserva apartada (`tomarReserva`). */

export type EstadoGuardado =
  | 'abierto' | 'cerrado' | 'no-paso' | 'pagado' | 'guardada' | 'suelta' | 'por-devolver' | 'devuelto' | 'por-cobrar' | 'cobrado'
  | 'raro' | 'atorado';

export interface PagoGuardado {
  readonly id: string;
  readonly tipo: 'anticipo' | 'garantia';
  readonly con: 'tarjeta' | 'transferencia';
  readonly estado: EstadoGuardado;
  readonly pedido: number;
  /** Lo que entró, o lo que se pidió si todavía no se sabe. */
  readonly centavos: number;
  readonly falta: 'devolver' | 'cobrar' | null;
  readonly suyo: string | null;
  /** Se quedó en la casa, y ya salió en un corte. */
  readonly enCorte: boolean;
}

/** Los de una reserva, para leerlos junto con ella. `r` es `reservas_linea`. */
export const PAGOS_DE_LA_RESERVA = sql<readonly PagoGuardado[]>`(
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'tipo', x.tipo, 'con', x.con, 'estado', x.estado, 'pedido', x.centavos,
           'centavos', coalesce(x.llego_centavos, x.centavos), 'falta', x.falta, 'suyo', x.suyo,
           'enCorte', x.corte_id is not null) order by x.creado_en, x.id), '[]')
    from reservas_pagos x where x.reserva_id = r.id)`;

export async function abrirPago(
  tx: Transaccion,
  organizacionId: string,
  { reservaId, tipo, con, centavos, ahora }: {
    readonly reservaId: string;
    readonly tipo: PagoGuardado['tipo'];
    readonly con: PagoGuardado['con'];
    readonly centavos: number;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('reservas_pagos')
    .values({ organizacion_id: organizacionId, reserva_id: reservaId, tipo, con, centavos, creado_en: ahora, cambiado_en: ahora })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** Contesta si estaba como se vio. `de`: sólo si sigue así. */
export async function ponerPago(
  tx: Transaccion,
  organizacionId: string,
  pagoId: string,
  { estado, falta = null, llego, ahora, de }: {
    readonly estado: EstadoGuardado;
    readonly falta?: PagoGuardado['falta'];
    readonly llego?: number;
    readonly ahora: Date;
    readonly de?: EstadoGuardado;
  },
): Promise<boolean> {
  const { numUpdatedRows } = await tx
    .updateTable('reservas_pagos')
    .set({ estado, falta, cambiado_en: ahora, ...(llego !== undefined && { llego_centavos: llego }) })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', pagoId)
    .$if(de !== undefined, (consulta) => consulta.where('estado', '=', de ?? ''))
    .executeTakeFirst();
  return numUpdatedRows > 0n;
}

/** Cómo le puso el proveedor. El primero que se sabe se queda: el mismo cobro no cambia de nombre. */
export async function anotarSuyo(tx: Transaccion, organizacionId: string, pagoId: string, suyo: string): Promise<void> {
  await tx
    .updateTable('reservas_pagos')
    .set({ suyo })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', pagoId)
    .where('suyo', 'is', null)
    .execute();
}

// ── Lo que dice el proveedor ────────────────────────────────────────────────

export interface AvisoGuardado {
  readonly evento: string;
  /** La nuestra, si la mandó. */
  readonly referencia: string | null;
  readonly suyo: string;
  readonly que: 'pagado' | 'guardada' | 'no-paso';
  readonly centavos: number;
}

/** Repetido, se queda el primero. */
export async function guardarAviso(tx: Transaccion, organizacionId: string, aviso: AvisoGuardado, ahora: Date): Promise<void> {
  await tx
    .insertInto('reservas_avisos_pago')
    .values({ ...aviso, organizacion_id: organizacionId, recibido_en: ahora })
    .onConflict((ya) => ya.columns(['organizacion_id', 'evento']).doNothing())
    .execute();
}

export interface AvisoPorAplicar extends AvisoGuardado {
  readonly pagoId: string;
  readonly reservaId: string;
}

/** Los que ya se sabe de qué pago son y no se han aplicado, en el orden en que llegaron. */
export async function avisosPorAplicar(tx: Transaccion, organizacionId: string): Promise<readonly AvisoPorAplicar[]> {
  const { rows } = await sql<AvisoPorAplicar>`
    select a.evento, a.referencia, a.suyo, a.que, a.centavos, p.id as "pagoId", p.reserva_id as "reservaId"
      from reservas_avisos_pago a
      join reservas_pagos p on p.organizacion_id = a.organizacion_id
       and case when a.referencia is null then p.suyo = a.suyo else p.id = a.referencia end
     where a.organizacion_id = ${organizacionId} and a.aplicado_en is null
     order by a.recibido_en, a.evento limit 50
  `.execute(tx);
  return rows;
}

/** Falso: alguien más lo aplicó primero. */
export async function marcarAplicado(tx: Transaccion, organizacionId: string, evento: string, ahora: Date): Promise<boolean> {
  const { numUpdatedRows } = await tx
    .updateTable('reservas_avisos_pago')
    .set({ aplicado_en: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('evento', '=', evento)
    .where('aplicado_en', 'is', null)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
}

// ── Lo que hay que mover ────────────────────────────────────────────────────

export interface PorMover {
  readonly id: string;
  readonly reservaId: string;
  readonly estado: 'por-devolver' | 'por-cobrar';
  readonly suyo: string;
  readonly centavos: number;
}

/** Lo que falta pedirle al proveedor. Sin su nombre no hay a quién pedírselo: espera a que se sepa. */
export async function pagosPorMover(tx: Transaccion, organizacionId: string): Promise<readonly PorMover[]> {
  const { rows } = await sql<PorMover>`
    select id, reserva_id as "reservaId", estado, suyo, coalesce(llego_centavos, centavos) as centavos
      from reservas_pagos
     where organizacion_id = ${organizacionId} and estado in ('por-devolver', 'por-cobrar') and suyo is not null
     order by cambiado_en, id limit 20
  `.execute(tx);
  return rows;
}

// ── Lo que se queda en la casa ──────────────────────────────────────────────

/** De quien no llegó, o canceló tarde, lo que no se le devuelve. `r` es `reservas_linea` y `p`, `reservas_pagos`. */
const SE_QUEDA = sql`r.estado in ('no-llego', 'cancelada') and p.estado in ('pagado', 'cobrado')`;

interface DondeSeQueda {
  readonly organizacionId: string;
  readonly sucursalId: string;
}

/** Lo que todavía no sale en ningún corte, con sus personas apartadas: mientras, nadie puede decir que sí llegaron. */
export async function apartarLoQueSeQueda(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeQueda,
): Promise<readonly { readonly pagoId: string; readonly centavos: number }[]> {
  const sinCorte = sql`p.organizacion_id = ${organizacionId} and r.sucursal_id = ${sucursalId} and p.corte_id is null and ${SE_QUEDA}`;
  const { rows: personas } = await sql<{ id: string }>`
    select id from reservas_personas
     where id in (select r.persona_id from reservas_pagos p join reservas_linea r on r.id = p.reserva_id where ${sinCorte})
     order by id for update
  `.execute(tx);
  if (personas.length === 0) return [];
  // Se vuelve a leer: mientras se esperaba, otra caja pudo cerrar o alguien pudo llegar.
  const { rows } = await sql<{ pagoId: string; centavos: number }>`
    select p.id as "pagoId", coalesce(p.llego_centavos, p.centavos) as centavos
      from reservas_pagos p join reservas_linea r on r.id = p.reserva_id
     where ${sinCorte} and r.persona_id = any(${personas.map(({ id }) => id)}::uuid[])
  `.execute(tx);
  return rows;
}

/** Salió en ese corte, y en ningún otro. */
export async function anotarCorte(tx: Transaccion, organizacionId: string, pagos: readonly string[], cajaId: string): Promise<void> {
  if (pagos.length === 0) return;
  await tx
    .updateTable('reservas_pagos')
    .set({ corte_id: cajaId })
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', pagos)
    .execute();
}

export interface LoQueSeQueda {
  readonly reservaId: string;
  readonly folio: string;
  readonly nombre: string;
  readonly dia: string;
  readonly porque: 'no-llego' | 'cancelada';
  readonly centavos: number;
}

/** Lo de ese corte y, si la caja sigue abierta, lo que no ha salido en ninguno. */
export async function loQueSeQueda(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeQueda,
  { cajaId, abierta }: { readonly cajaId: string; readonly abierta: boolean },
): Promise<readonly LoQueSeQueda[]> {
  const { rows } = await sql<LoQueSeQueda>`
    select r.id as "reservaId", r.folio, coalesce(r.nombre, '') as nombre, to_char(r.dia, 'YYYY-MM-DD') as dia, r.estado as porque,
           sum(coalesce(p.llego_centavos, p.centavos))::int as centavos
      from reservas_pagos p join reservas_linea r on r.id = p.reserva_id
     where p.organizacion_id = ${organizacionId} and r.sucursal_id = ${sucursalId} and ${SE_QUEDA}
       and (p.corte_id = ${cajaId} or (${abierta}::boolean and p.corte_id is null))
     group by r.id order by r.inicia, r.id
  `.execute(tx);
  return rows;
}
