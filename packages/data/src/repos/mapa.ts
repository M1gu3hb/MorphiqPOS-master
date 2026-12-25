import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Lo que se escribe al editar el mapa de mesas. Para verlo, `salon.ts`. */

export interface DondeEsta {
  readonly organizacionId: string;
  readonly sucursalId: string;
}

/**
 * Aparta el mapa de una sucursal: quien guarda espera al que ya estaba guardando. Va antes que las mesas, y
 * no le estorba a quien abre una cuenta.
 */
export async function apartarMapa(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
): Promise<void> {
  await tx
    .selectFrom('sucursales')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', sucursalId)
    .forNoKeyUpdate()
    .executeTakeFirstOrThrow();
}

/** El número que le toca a la próxima mesa. No se repiten en todo el negocio. */
export async function siguienteNumero(tx: Transaccion, organizacionId: string): Promise<number> {
  const { ultimo } = await tx
    .selectFrom('mesas')
    .select((e) => e.fn.max('numero').as('ultimo'))
    .where('organizacion_id', '=', organizacionId)
    .where('activa', '=', true)
    .executeTakeFirstOrThrow();
  return (ultimo ?? 0) + 1;
}

/** Cuáles de esos números ya los tiene una mesa de otra sucursal, y cuál. */
export async function numerosDeOtraSucursal(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  numeros: readonly number[],
): Promise<readonly { readonly numero: number; readonly sucursal: string }[]> {
  if (numeros.length === 0) return [];
  return tx
    .selectFrom('mesas as m')
    .innerJoin('sucursales as s', 's.id', 'm.sucursal_id')
    .select(['m.numero', 's.nombre as sucursal'])
    .where('m.organizacion_id', '=', organizacionId)
    .where('m.sucursal_id', '<>', sucursalId)
    .where('m.activa', '=', true)
    .where('m.numero', 'in', [...numeros])
    .orderBy('m.numero')
    .execute();
}

/** Las reservas que esperan esas mesas, de hoy en adelante. La más próxima primero. */
export async function reservasPorVenir(
  tx: Transaccion,
  organizacionId: string,
  mesaIds: readonly string[],
  hoy: string,
): Promise<readonly { readonly mesaId: string; readonly dia: string; readonly hora: string }[]> {
  if (mesaIds.length === 0) return [];
  const { rows } = await sql<{ mesaId: string; dia: string; hora: string }>`
    select mesa_id as "mesaId", to_char(dia, 'YYYY-MM-DD') as dia, hora
      from reservas_mesa
     where organizacion_id = ${organizacionId} and mesa_id = any(${mesaIds}::uuid[])
       and estado = 'apartada' and dia >= ${hoy}::date
     order by dia, hora
  `.execute(tx);
  return rows;
}

export interface PisoPorEscribir {
  readonly id: string;
  readonly nombre: string;
  readonly orden: number;
}

/**
 * Los tres de abajo ponen lo nuevo, cambian lo que ya estaba y regresan lo quitado, por su id. Devuelven
 * cuántos quedaron: si faltan, alguno de esos ids es de otra sucursal o de otro negocio, y no se tocó.
 */
export async function ponerPisos(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  pisos: readonly PisoPorEscribir[],
): Promise<number> {
  if (pisos.length === 0) return 0;
  const filas = await tx
    .insertInto('pisos')
    .values(
      pisos.map((piso) => ({ ...piso, organizacion_id: organizacionId, sucursal_id: sucursalId })),
    )
    .onConflict((ya) =>
      ya
        .column('id')
        .doUpdateSet((e) => ({
          nombre: e.ref('excluded.nombre'),
          orden: e.ref('excluded.orden'),
          activo: true,
        }))
        .where('pisos.organizacion_id', '=', organizacionId)
        .where('pisos.sucursal_id', '=', sucursalId),
    )
    .returning('id')
    .execute();
  return filas.length;
}

/** Una de todo el negocio se vuelve de esta sucursal, menos si también tiene mesas en otra. */
const deQuienQueda = (sucursalId: string) => sql<string | null>`
  case when zonas.sucursal_id is null and exists (
         select 1 from mesas x
          where x.zona_id = zonas.id and x.activa and x.sucursal_id <> ${sucursalId})
       then null else ${sucursalId}::uuid end`;

export async function ponerZonas(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  zonas: readonly (PisoPorEscribir & { readonly pisoId: string | null })[],
  /** Las que se ven aquí. Una de todo el negocio que sólo tiene mesas en otra sucursal no se toca. */
  visibles: readonly string[],
): Promise<number> {
  if (zonas.length === 0) return 0;
  const filas = await tx
    .insertInto('zonas')
    .values(
      zonas.map(({ id, nombre, orden, pisoId }) => ({
        id,
        nombre,
        orden,
        organizacion_id: organizacionId,
        sucursal_id: sucursalId,
        piso_id: pisoId,
      })),
    )
    .onConflict((ya) =>
      ya
        .column('id')
        .doUpdateSet((e) => ({
          nombre: e.ref('excluded.nombre'),
          orden: e.ref('excluded.orden'),
          piso_id: e.ref('excluded.piso_id'),
          sucursal_id: deQuienQueda(sucursalId),
          activa: true,
        }))
        .where('zonas.organizacion_id', '=', organizacionId)
        .where(sql<boolean>`(zonas.sucursal_id = ${sucursalId} or zonas.id = any(${visibles}::uuid[]))`),
    )
    .returning('id')
    .execute();
  return filas.length;
}

export interface MesaPorEscribir {
  readonly id: string;
  readonly numero: number;
  readonly nombre: string | null;
  readonly zonaId: string | null;
  readonly capacidad: number;
  readonly forma: string;
  readonly tamano: string;
  readonly x: number;
  readonly y: number;
  readonly acomodo: unknown;
}

/** De una que ya estaba no cambia nada de su servicio: ni la cuenta, ni la gente, ni quién la atiende. */
export async function ponerMesas(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  mesas: readonly MesaPorEscribir[],
): Promise<number> {
  if (mesas.length === 0) return 0;
  const filas = await tx
    .insertInto('mesas')
    .values(
      mesas.map(({ zonaId, x, y, acomodo, ...mesa }) => ({
        ...mesa,
        organizacion_id: organizacionId,
        sucursal_id: sucursalId,
        zona_id: zonaId,
        posicion_x: x,
        posicion_y: y,
        orden: mesa.numero,
        acomodo: acomodo === null ? null : JSON.stringify(acomodo),
      })),
    )
    .onConflict((ya) =>
      ya
        .column('id')
        .doUpdateSet((e) => ({
          numero: e.ref('excluded.numero'),
          nombre: e.ref('excluded.nombre'),
          zona_id: e.ref('excluded.zona_id'),
          capacidad: e.ref('excluded.capacidad'),
          forma: e.ref('excluded.forma'),
          tamano: e.ref('excluded.tamano'),
          posicion_x: e.ref('excluded.posicion_x'),
          posicion_y: e.ref('excluded.posicion_y'),
          acomodo: e.ref('excluded.acomodo'),
          activa: true,
        }))
        .where('mesas.organizacion_id', '=', organizacionId)
        .where('mesas.sucursal_id', '=', sucursalId),
    )
    .returning('id')
    .execute();
  return filas.length;
}

/** Quién atiende de fijo cada una de esas mesas de esta sucursal. Nulo: nadie. */
export async function ponerDeFijo(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  mesas: readonly { readonly mesaId: string; readonly empleadoId: string | null }[],
): Promise<void> {
  if (mesas.length === 0) return;
  await sql`
    update mesas m set empleado_asignado_id = d."empleadoId"
      from json_to_recordset(${JSON.stringify(mesas)}::json) d ("mesaId" uuid, "empleadoId" uuid)
     where m.id = d."mesaId" and m.organizacion_id = ${organizacionId} and m.sucursal_id = ${sucursalId}
  `.execute(tx);
}

/** Da de baja mesas de esta sucursal. No se borran: sus cuentas las siguen nombrando. */
export async function quitarMesas(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .updateTable('mesas')
    .set({ activa: false })
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('id', 'in', [...ids])
    .execute();
}

/** Una de todo el negocio con mesas en otra sucursal sólo deja de verse en ésta, porque aquí ya no tiene. */
export async function quitarZonas(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .updateTable('zonas')
    .set({ activa: false, sucursal_id: sucursalId })
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .where(sql<boolean>`${deQuienQueda(sucursalId)} is not null`)
    .execute();
}

export async function quitarPisos(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeEsta,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .updateTable('pisos')
    .set({ activo: false })
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('id', 'in', [...ids])
    .execute();
}
