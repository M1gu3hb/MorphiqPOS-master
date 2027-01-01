import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Las secciones de la carta: crearlas, nombrarlas, ordenarlas, y quitarlas sin perder a dónde pasó lo suyo. */

/** Las aparta todas: mientras se ordenan o se quita una, nadie le agrega un platillo a ninguna. */
export async function apartarTodas(tx: Transaccion, organizacionId: string): Promise<void> {
  await sql`
    select id from categorias where organizacion_id = ${organizacionId} and tipo = 'producto' order by id for update
  `.execute(tx);
}

/** Una que ya no está en la carta no le estorba a otra con su nombre. El suyo queda en `quitada`. */
async function soltarNombre(tx: Transaccion, organizacionId: string, nombre: string): Promise<void> {
  await sql`
    update categorias
       set nombre = nombre || ' · ' || id::text
     where organizacion_id = ${organizacionId} and tipo = 'producto' and not activa
       and public.clave_texto(nombre) = public.clave_texto(${nombre})
  `.execute(tx);
}

/** Al final de la carta, sin estación propia: la prepara la general. */
export async function crear(tx: Transaccion, organizacionId: string, nombre: string): Promise<string> {
  await soltarNombre(tx, organizacionId, nombre);
  const { rows } = await sql<{ id: string }>`
    insert into categorias (organizacion_id, tipo, nombre, orden)
    select ${organizacionId}, 'producto', ${nombre}, coalesce(max(orden) + 1, 0)
      from categorias where organizacion_id = ${organizacionId} and tipo = 'producto' and activa
    returning id
  `.execute(tx);
  if (rows[0] === undefined) throw new Error('No se creó la sección.');
  return rows[0].id;
}

export async function renombrar(tx: Transaccion, organizacionId: string, id: string, nombre: string): Promise<void> {
  await soltarNombre(tx, organizacionId, nombre);
  await tx
    .updateTable('categorias')
    .set({ nombre })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .execute();
}

export async function ordenar(tx: Transaccion, organizacionId: string, ids: readonly string[]): Promise<void> {
  await sql`
    update categorias k set orden = x.lugar - 1
      from unnest(${[...ids]}::uuid[]) with ordinality as x (id, lugar)
     where k.id = x.id and k.organizacion_id = ${organizacionId}
  `.execute(tx);
}

export interface SuPlatillo {
  readonly id: string;
  readonly nombre: string;
  readonly activo: boolean;
}

/** Todo lo que hay en una, también lo que ya no está en la carta, en el orden en que se ve. */
export async function susPlatillos(
  tx: Transaccion,
  organizacionId: string,
  id: string,
): Promise<readonly SuPlatillo[]> {
  const { rows } = await sql<SuPlatillo>`
    select id, nombre, activo from productos
     where organizacion_id = ${organizacionId} and categoria_id = ${id}
     order by orden_en_categoria nulls last, nombre, id
  `.execute(tx);
  return rows;
}

export async function susNombres(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
): Promise<readonly { readonly id: string; readonly nombre: string }[]> {
  if (ids.length === 0) return [];
  return tx
    .selectFrom('productos')
    .select(['id', 'nombre'])
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .orderBy('nombre')
    .orderBy('id')
    .execute();
}

/** El primero que en las dos se llama igual y se vende en las dos. */
export async function elRepetido(
  tx: Transaccion,
  organizacionId: string,
  una: string,
  otra: string,
): Promise<string | null> {
  const { rows } = await sql<{ nombre: string }>`
    select p.nombre from productos p
      join productos q on q.organizacion_id = p.organizacion_id and q.categoria_id = ${otra} and q.activo
                      and public.clave_texto(q.nombre) = public.clave_texto(p.nombre)
     where p.organizacion_id = ${organizacionId} and p.categoria_id = ${una} and p.activo
     order by p.nombre limit 1
  `.execute(tx);
  return rows[0]?.nombre ?? null;
}

export interface DeEstacion {
  readonly id: string;
  readonly estacionId: string;
}

/**
 * Pasa unos platillos de una sección a otra. Los sigue preparando la misma estación: el que iba con la de su sección se
 * la lleva puesta si la otra tiene una distinta, y deja de llevarla si es la misma.
 */
export async function pasar(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
  { de, a }: { readonly de: DeEstacion; readonly a: DeEstacion },
): Promise<void> {
  await sql`
    update productos p
       set categoria_id = ${a.id}, version = p.version + 1,
           estacion_preparacion_id = case when p.area_preparacion = 'ninguno' then p.estacion_preparacion_id
             else nullif(coalesce((select e.id from estaciones_preparacion e
                                    where e.id = p.estacion_preparacion_id and e.activa), ${de.estacionId}::uuid),
                         ${a.estacionId}::uuid) end
     where p.organizacion_id = ${organizacionId} and p.categoria_id = ${de.id} and p.id = any(${[...ids]}::uuid[])
  `.execute(tx);
}

export interface SeccionQuitada {
  readonly id: string;
  readonly nombre: string;
  /** Nula: estaba vacía. */
  readonly pasaronA: string | null;
  readonly platillos: readonly string[];
}

export async function quitar(
  tx: Transaccion,
  organizacionId: string,
  { id, ...que }: SeccionQuitada,
  ahora: Date,
): Promise<void> {
  const quitada = JSON.stringify({ ...que, en: ahora.toISOString() });
  await sql`
    update categorias set activa = false, quitada = ${quitada}::jsonb
     where organizacion_id = ${organizacionId} and id = ${id}
  `.execute(tx);
}

/** Las que se quitaron y pueden regresar, la última primero. */
export const lasQuitadas = (organizacionId: string) => sql<SeccionQuitada>`
    select id, quitada ->> 'nombre' as nombre, quitada ->> 'pasaronA' as "pasaronA", quitada -> 'platillos' as platillos
      from categorias
     where organizacion_id = ${organizacionId} and tipo = 'producto' and not activa and quitada is not null
     order by quitada ->> 'en' desc, id
  `;

export async function leerQuitadas(tx: Transaccion, organizacionId: string): Promise<readonly SeccionQuitada[]> {
  const { rows } = await lasQuitadas(organizacionId).execute(tx);
  return rows;
}

/** Vuelve a la carta con su nombre, en el lugar que tenía. */
export async function regresar(tx: Transaccion, organizacionId: string, id: string): Promise<void> {
  await sql`
    update categorias set activa = true, nombre = quitada ->> 'nombre', quitada = null
     where organizacion_id = ${organizacionId} and id = ${id}
  `.execute(tx);
}
