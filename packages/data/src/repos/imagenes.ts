import { sql, type Kysely } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Esquema } from '../esquema.ts';

/** Las imágenes que subió cada negocio: dónde quedaron, si se usan y cuáles hay que quitar del almacén. */

export { hayImagenes } from './hay-imagenes.ts';

export interface ImagenNueva {
  readonly id: string;
  readonly uso: string;
  readonly direccion: string;
  readonly archivos: readonly string[];
  readonly bytes: number;
  readonly creadaEn: Date;
}

/** Cuántas ocupa el negocio. Los que suben al mismo tiempo van en fila: ninguno cuenta sin el otro. */
export async function contar(tx: Transaccion, organizacionId: string): Promise<number> {
  await sql`select pg_advisory_xact_lock(hashtext('morphiqpos.imagenes'), hashtext(${organizacionId}))`.execute(tx);
  const { cuantas } = await tx
    .selectFrom('imagenes')
    .select((eb) => eb.fn.countAll<bigint>().as('cuantas'))
    .where('organizacion_id', '=', organizacionId)
    .executeTakeFirstOrThrow();
  return Number(cuantas);
}

export async function apartarLugar(tx: Transaccion, organizacionId: string, una: ImagenNueva): Promise<void> {
  await tx
    .insertInto('imagenes')
    .values({
      id: una.id,
      organizacion_id: organizacionId,
      uso: una.uso,
      direccion: una.direccion,
      archivos: [...una.archivos],
      bytes: una.bytes,
      creada_en: una.creadaEn,
    })
    .execute();
}

/** `falta`: tiene su lugar y no ha llegado. Nulo: ya se quitó, o no es suya. */
export async function comoVa(db: Kysely<Esquema>, organizacionId: string, id: string): Promise<'falta' | 'lista' | null> {
  const una = await db
    .selectFrom('imagenes')
    .select(['subida_en', 'quitada_en'])
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .executeTakeFirst();
  if (una === undefined || una.quitada_en !== null) return null;
  return una.subida_en === null ? 'falta' : 'lista';
}

/** Falso si mientras llegaba se quitó: ya no sirve. */
export async function yaLlego(db: Kysely<Esquema>, organizacionId: string, id: string, cuando: Date): Promise<boolean> {
  const { numUpdatedRows } = await db
    .updateTable('imagenes')
    .set({ subida_en: cuando })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .where('quitada_en', 'is', null)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
}

/** ¿Es una suya, para eso, y ya está en el almacén? La aparta: mientras se pone donde va, nadie la quita. */
export async function sePuedeUsar(tx: Transaccion, organizacionId: string, uso: string, direccion: string): Promise<boolean> {
  const { rows } = await sql`
    select 1 from imagenes
     where organizacion_id = ${organizacionId} and uso = ${uso} and direccion = ${direccion}
       and subida_en is not null and quitada_en is null
       for share`.execute(tx);
  return rows.length > 0;
}

/**
 * Alguien la tiene puesta. Se mira en todos los negocios: al igualar uno con otro, los dos usan la misma. El logo y la portada van
 * dentro de unos ajustes, así que ahí se busca su dirección.
 */
const SE_USA = sql<boolean>`(case i.uso
  when 'platillo' then exists (select 1 from productos p where p.imagen_url = i.direccion)
  else exists (select 1 from configuracion c where strpos(c.valores::text, i.direccion) > 0)
    or exists (select 1 from reservas_ajustes r where strpos(r.ajustes::text, i.direccion) > 0) end)`;

/** Anota desde cuándo no se usa cada una de las suyas, y lo borra de las que se volvieron a usar. */
export async function anotarLasSueltas(tx: Transaccion, organizacionId: string, ahora: Date): Promise<void> {
  await sql`
    update imagenes i set suelta_desde = case when i.suelta_desde is null then ${ahora}::timestamptz end
     where i.organizacion_id = ${organizacionId} and i.quitada_en is null and ${SE_USA} = (i.suelta_desde is not null)
  `.execute(tx);
}

/** Cuántas se quitan de una vez. */
const POR_VUELTA = 20;

/**
 * Las que llevan sueltas desde antes de `desde` ya no se pueden usar. Van en dos pasos: primero se apartan, y ya apartadas se vuelve a
 * ver si alguien las puso mientras tanto.
 */
export async function retirarLasSueltas(tx: Transaccion, organizacionId: string, desde: Date, ahora: Date): Promise<void> {
  const { rows } = await sql<{ id: string }>`
    select id from imagenes
     where organizacion_id = ${organizacionId} and quitada_en is null and suelta_desde < ${desde}
     order by suelta_desde limit ${POR_VUELTA} for update skip locked`.execute(tx);
  if (rows.length === 0) return;
  await sql`
    update imagenes i set quitada_en = ${ahora}
     where i.id = any(${rows.map(({ id }) => id)}::uuid[]) and not ${SE_USA}`.execute(tx);
}

/** Las que ya no se usan y cuyos archivos siguen en el almacén. */
export async function porBorrar(
  db: Kysely<Esquema>,
  organizacionId: string,
): Promise<readonly { readonly id: string; readonly archivos: readonly string[] }[]> {
  return db
    .selectFrom('imagenes')
    .select(['id', 'archivos'])
    .where('organizacion_id', '=', organizacionId)
    .where('quitada_en', 'is not', null)
    .orderBy('quitada_en')
    .limit(POR_VUELTA)
    .execute();
}

export async function borrar(db: Kysely<Esquema>, organizacionId: string, id: string): Promise<void> {
  await db
    .deleteFrom('imagenes')
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .where('quitada_en', 'is not', null)
    .execute();
}
