import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Los anticipos de las reservas, ya en la cuenta de su mesa. Se escriben con la cuenta apartada. */

export interface AnticipoGuardado {
  readonly reservaId: string;
  readonly folio: string;
  readonly centavos: number;
  /** Nulo mientras la cuenta sigue abierta. */
  readonly usadoCentavos: number | null;
}

/** Lo que se le resta a la cuenta `o` mientras no se cierra. */
export const ANTICIPO_POR_USAR = sql`coalesce((select sum(a.centavos) from reservas_anticipos a
  where a.orden_id = o.id and a.usado_centavos is null), 0)`;

/** El primero que llegó, primero. */
export async function leerAnticipos(tx: Transaccion, organizacionId: string, cuentaId: string): Promise<readonly AnticipoGuardado[]> {
  return tx
    .selectFrom('reservas_anticipos as a')
    .innerJoin('reservas_linea as r', 'r.id', 'a.reserva_id')
    .select(['a.reserva_id as reservaId', 'r.folio', 'a.centavos', 'a.usado_centavos as usadoCentavos'])
    .where('a.organizacion_id', '=', organizacionId)
    .where('a.orden_id', '=', cuentaId)
    .orderBy('a.puesto_en')
    .orderBy('a.reserva_id')
    .execute();
}

/** Falso: ya está en una cuenta. */
export async function ponerAnticipo(
  tx: Transaccion,
  { organizacionId, sucursalId, reservaId, cuentaId, centavos, ahora }: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly reservaId: string;
    readonly cuentaId: string;
    readonly centavos: number;
    readonly ahora: Date;
  },
): Promise<boolean> {
  const lugar = { orden_id: cuentaId, centavos, puesto_en: ahora };
  const { numInsertedOrUpdatedRows = 0n } = await tx
    .insertInto('reservas_anticipos')
    .values({ ...lugar, reserva_id: reservaId, organizacion_id: organizacionId, sucursal_id: sucursalId })
    .onConflict((ya) => ya.column('reserva_id').doUpdateSet(lugar).where('reservas_anticipos.orden_id', 'is', null))
    .executeTakeFirst();
  return numInsertedOrUpdatedRows > 0n;
}

/**
 * Se levantó: sale de esa cuenta y espera a que se siente otra vez. También si la mesa se liberó sin pedir. Falso: no está en
 * ninguna, ya pagó algo, o gerencia ya resolvió qué se hacía con él.
 */
export async function quitarAnticipo(tx: Transaccion, organizacionId: string, reservaId: string): Promise<boolean> {
  const { numUpdatedRows } = await tx
    .updateTable('reservas_anticipos')
    .set({ orden_id: null, usado_centavos: null, cerrado_en: null })
    .where('organizacion_id', '=', organizacionId)
    .where('reserva_id', '=', reservaId)
    .where('orden_id', 'is not', null)
    .where('resuelto_en', 'is', null)
    .where(sql<boolean>`coalesce(usado_centavos, 0) = 0`)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
}

/** Se juntaron dos cuentas. */
export async function pasarAnticipos(tx: Transaccion, organizacionId: string, de: string, a: string): Promise<void> {
  await tx
    .updateTable('reservas_anticipos')
    .set({ orden_id: a })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', de)
    .execute();
}

export async function usarAnticipos(
  tx: Transaccion,
  organizacionId: string,
  cada: readonly { readonly reservaId: string; readonly usadoCentavos: number }[],
  ahora: Date,
): Promise<void> {
  for (const { reservaId, usadoCentavos } of cada) {
    await tx
      .updateTable('reservas_anticipos')
      .set({ usado_centavos: usadoCentavos, cerrado_en: ahora })
      .where('organizacion_id', '=', organizacionId)
      .where('reserva_id', '=', reservaId)
      .execute();
  }
}

/**
 * De esa cuenta ya no se cobró nada: su anticipo queda entero, por resolver. Si gerencia ya había resuelto lo que sobraba, eso
 * ya no está aquí: sólo queda lo que se había usado.
 */
export async function nadaUsado(tx: Transaccion, organizacionId: string, cuentaId: string, ahora: Date): Promise<void> {
  await tx
    .updateTable('reservas_anticipos')
    .set({
      centavos: sql<number>`case when resuelto_en is null then centavos else usado_centavos end`,
      usado_centavos: 0, cerrado_en: ahora, resuelto_en: null, resolvio_id: null, nota: null,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .where(sql<boolean>`usado_centavos is distinct from 0`)
    .execute();
}

interface DeEsePago {
  readonly organizacionId: string;
  readonly cuentaId: string;
  readonly centavos: bigint;
}
/** Una cuenta con varios anticipos los guarda en pagos distintos, cada uno con el folio de su reserva. */
const elDeEsePago = ({ organizacionId, cuentaId }: DeEsePago, pagoId: string) => sql`
  a.organizacion_id = ${organizacionId} and a.orden_id = ${cuentaId}
    and exists (select 1 from pagos p join reservas_linea r on r.folio = p.referencia
                 where p.id = ${pagoId} and p.orden_id = a.orden_id and p.metodo = 'anticipo' and r.id = a.reserva_id)`;

/** Se devolvió algo de lo que pagó: vuelve a sobrar, y lo resuelve gerencia. Lo que ya había resuelto no cuenta otra vez. */
export async function dejarDeUsar(
  tx: Transaccion,
  { pagoId, ahora, ...de }: DeEsePago & { readonly pagoId: string; readonly ahora: Date },
): Promise<boolean> {
  const { numAffectedRows = 0n } = await sql`
    update reservas_anticipos a
       set centavos = case when a.resuelto_en is null then a.centavos else a.usado_centavos end,
           usado_centavos = a.usado_centavos - ${de.centavos}::int, cerrado_en = ${ahora},
           resuelto_en = null, resolvio_id = null, nota = null
     where ${elDeEsePago(de, pagoId)} and a.usado_centavos >= ${de.centavos}::int
  `.execute(tx);
  return numAffectedRows === 1n;
}

/** Se deshizo esa devolución. Falso: gerencia ya resolvió qué se hacía con eso, o ya está en otra cuenta. */
export async function volverAUsar(
  tx: Transaccion,
  { operacionId, ...de }: Omit<DeEsePago, 'centavos'> & { readonly operacionId: string },
): Promise<boolean> {
  const { rows } = await sql<{ readonly pagoId: string; readonly centavos: bigint }>`
    select coalesce(d.pago_id, d.de_pago_id) as "pagoId", d.monto_centavos as centavos from devoluciones d
     where d.organizacion_id = ${de.organizacionId} and d.operacion_id = ${operacionId} and d.metodo = 'anticipo'
  `.execute(tx);
  for (const { pagoId, centavos } of rows) {
    const { numAffectedRows = 0n } = await sql`
      update reservas_anticipos a set usado_centavos = a.usado_centavos + ${centavos}::int
       where ${elDeEsePago({ ...de, centavos }, pagoId)} and a.resuelto_en is null
         and a.usado_centavos + ${centavos}::int <= a.centavos
    `.execute(tx);
    if (numAffectedRows !== 1n) return false;
  }
  return true;
}

export interface AnticipoPorResolver {
  readonly reservaId: string;
  readonly folio: string;
  readonly dia: string;
  readonly nombre: string | null;
  readonly centavos: number;
  readonly usadoCentavos: number;
  readonly serie: string;
  readonly folioDeLaCuenta: bigint | null;
  readonly cerradoEn: Date;
}

/** Los que sobraron, el más viejo primero. */
export async function porResolver(
  tx: Transaccion,
  { organizacionId, sucursalId }: { readonly organizacionId: string; readonly sucursalId: string },
): Promise<readonly AnticipoPorResolver[]> {
  const { rows } = await sql<AnticipoPorResolver>`
    select a.reserva_id as "reservaId", r.folio, to_char(r.dia, 'YYYY-MM-DD') as dia, r.nombre, a.centavos,
           a.usado_centavos as "usadoCentavos", o.serie, o.folio as "folioDeLaCuenta", a.cerrado_en as "cerradoEn"
      from reservas_anticipos a
      join reservas_linea r on r.id = a.reserva_id
      join ordenes o on o.id = a.orden_id
     where a.organizacion_id = ${organizacionId} and a.sucursal_id = ${sucursalId}
       and a.resuelto_en is null and a.usado_centavos < a.centavos
     order by a.cerrado_en, a.reserva_id limit 200
  `.execute(tx);
  return rows;
}

/** Cuánto sobraba. Nulo: no sobra nada, o ya se resolvió. */
export async function resolverAnticipo(
  tx: Transaccion,
  { organizacionId, sucursalId }: { readonly organizacionId: string; readonly sucursalId: string },
  { reservaId, nota, empleoId, ahora }: {
    readonly reservaId: string;
    readonly nota: string;
    readonly empleoId: string;
    readonly ahora: Date;
  },
): Promise<number | null> {
  const fila = await tx
    .updateTable('reservas_anticipos')
    .set({ resuelto_en: ahora, resolvio_id: empleoId, nota })
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('reserva_id', '=', reservaId)
    .where('resuelto_en', 'is', null)
    .whereRef('usado_centavos', '<', 'centavos')
    .returning(sql<number>`centavos - usado_centavos`.as('sobra'))
    .executeTakeFirst();
  return fila?.sobra ?? null;
}
