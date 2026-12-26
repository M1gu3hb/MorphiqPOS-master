import type { AjustesDeCocina, EstacionDeCocina } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Las estaciones de cocina y qué prepara cada una. Se cambian con los ajustes del negocio ya apartados. */

/**
 * Quién prepara un producto (`p`) de una categoría (`k`): la estación suya, si no la de su categoría y si no la
 * general. Una que se quitó ya no cuenta: lo suyo le toca a la siguiente.
 */
export const LA_QUE_PREPARA = sql.raw(`(
  select e.id, e.nombre, e.color from estaciones_preparacion e
   where e.organizacion_id = p.organizacion_id and e.activa
     and (e.id in (p.estacion_preparacion_id, k.estacion_preparacion_id) or e.es_general)
   order by (e.id = p.estacion_preparacion_id) desc nulls last,
            (e.id = k.estacion_preparacion_id) desc nulls last limit 1)`);

/** Las que se usan, con las comandas que tienen sin salir. */
export async function leerEstaciones(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly EstacionDeCocina[]> {
  return leer(tx, organizacionId, null);
}

/** Las de la pantalla de cocina: cuenta sólo esta sucursal, y una que se quitó sigue hasta acabar lo que tenía. */
export async function leerEstacionesVivas(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<readonly EstacionDeCocina[]> {
  return leer(tx, organizacionId, sucursalId);
}

async function leer(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string | null,
): Promise<readonly EstacionDeCocina[]> {
  const { rows } = await sql<EstacionDeCocina & { readonly activa: boolean }>`
    select e.id, e.nombre, e.color, e.es_general as general, e.orden, e.activa, v.cuantas as "enCurso"
      from estaciones_preparacion e
      join lateral (
        select count(*)::int as cuantas from comandas c
         where c.organizacion_id = e.organizacion_id and c.estacion_preparacion_id = e.id
           and (${sucursalId}::uuid is null or c.sucursal_id = ${sucursalId}::uuid)
           and c.estado in ('nuevo', 'en_preparacion', 'listo')) v on true
     where e.organizacion_id = ${organizacionId}
       and (e.activa or (${sucursalId}::uuid is not null and v.cuantas > 0))
     order by e.activa desc, e.orden, e.nombre, e.id
  `.execute(tx);
  return rows.map(({ activa, ...estacion }) => (activa ? estacion : { ...estacion, quitada: true }));
}

/** Toda la carta, por categorías, con la estación que la prepara y los platillos que van aparte. */
export async function leerQuePreparan(
  tx: Transaccion,
  organizacionId: string,
): Promise<AjustesDeCocina['categorias']> {
  const { rows } = await sql<AjustesDeCocina['categorias'][number]>`
    with suyas as (
      select k.id, k.nombre, k.orden, e.id as estacion_id
        from categorias k
        join lateral (
          select e.id from estaciones_preparacion e
           where e.organizacion_id = k.organizacion_id and e.activa
             and (e.id = k.estacion_preparacion_id or e.es_general)
           order by (e.id = k.estacion_preparacion_id) desc nulls last limit 1) e on true
       where k.organizacion_id = ${organizacionId} and k.activa and k.tipo = 'producto'
    ), platillos as (
      select p.categoria_id, e.id as estacion_id, count(*)::int as cuantos
        from productos p
        join categorias k on k.id = p.categoria_id and k.organizacion_id = p.organizacion_id
        join lateral ${LA_QUE_PREPARA} e on true
       where p.organizacion_id = ${organizacionId} and p.activo and p.destino = 'venta'
         and (p.visible_en_pos or p.visible_para_llevar)
       group by p.categoria_id, e.id
    )
    select s.id, s.nombre, s.estacion_id as "estacionId",
           coalesce(sum(p.cuantos), 0)::int as platillos,
           coalesce(json_agg(json_build_object('estacionId', p.estacion_id, 'platillos', p.cuantos)
                             order by p.cuantos desc, p.estacion_id)
                    filter (where p.estacion_id <> s.estacion_id), '[]') as aparte
      from suyas s left join platillos p on p.categoria_id = s.id
     group by s.id, s.nombre, s.orden, s.estacion_id
     order by s.orden, s.nombre, s.id
  `.execute(tx);
  return rows;
}

/** Cuánto tarda en salir una comanda, a la mitad de los casos. Nulo si desde entonces hay menos de `minimo`. */
export async function salenEnMinutos(
  tx: Transaccion,
  organizacionId: string,
  desde: Date,
  minimo: number,
): Promise<number | null> {
  const { rows } = await sql<{ cuantas: number; segundos: number | null }>`
    select count(*)::int as cuantas,
           percentile_cont(0.5) within group (order by extract(epoch from lista_en - created_at)) as segundos
      from comandas
     where organizacion_id = ${organizacionId} and created_at >= ${desde}
       and lista_en is not null and lista_en >= created_at and estado in ('listo', 'entregado')
  `.execute(tx);
  const [fila] = rows;
  if (fila === undefined || fila.segundos === null || fila.cuantas < minimo) return null;
  return Math.max(1, Math.round(fila.segundos / 60));
}

export interface EstacionGuardada {
  readonly id: string;
  readonly nombre: string;
  readonly activa: boolean;
  readonly general: boolean;
}

/** Todas, también las que se quitaron, apartadas: dos cambios no se cruzan. */
export async function apartarEstaciones(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly EstacionGuardada[]> {
  const { rows } = await sql<EstacionGuardada>`
    select id, nombre, activa, es_general as general from estaciones_preparacion
     where organizacion_id = ${organizacionId} order by id for update
  `.execute(tx);
  return rows;
}

/**
 * Dos nombres que se leen igual no pueden estar a la vez, ni aunque uno ya se haya quitado. Al quitado se le agrega el
 * principio de su id: ya no sale en ninguna lista, y sus comandas guardaron cómo se llamaba.
 */
export async function soltarElNombre(
  tx: Transaccion,
  organizacionId: string,
  nombre: string,
  menosId: string,
): Promise<void> {
  await sql`
    update estaciones_preparacion set nombre = nombre || ' ' || left(id::text, 8), updated_at = now()
     where organizacion_id = ${organizacionId} and not activa and id <> ${menosId}
       and clave_texto(nombre) = clave_texto(${nombre})
  `.execute(tx);
}

/** ¿Otra de las que se usan ya se llama así? Sin distinguir mayúsculas ni acentos. */
export async function yaSeLlamaAsi(
  tx: Transaccion,
  organizacionId: string,
  nombre: string,
  menosId: string,
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from estaciones_preparacion
     where organizacion_id = ${organizacionId} and activa and id <> ${menosId}
       and clave_texto(nombre) = clave_texto(${nombre})
  `.execute(tx);
  return rows.length > 0;
}

/** Agrega una, o regresa la que se había quitado. Falso: ese id es de otro negocio. */
export async function ponerEstacion(
  tx: Transaccion,
  organizacionId: string,
  { id, nombre, color }: { readonly id: string; readonly nombre: string; readonly color: string },
  ahora: Date,
): Promise<boolean> {
  const { rows } = await sql`
    insert into estaciones_preparacion as e (id, organizacion_id, nombre, color, orden, created_at, updated_at)
    values (${id}, ${organizacionId}, ${nombre}, ${color},
            (select coalesce(max(orden), 0) + 1 from estaciones_preparacion
              where organizacion_id = ${organizacionId} and activa), ${ahora}, ${ahora})
    on conflict (id) do update
       set nombre = excluded.nombre, color = excluded.color, activa = true, updated_at = ${ahora}
     where e.organizacion_id = excluded.organizacion_id
    returning e.id
  `.execute(tx);
  return rows.length > 0;
}

export async function cambiarEstacion(
  tx: Transaccion,
  organizacionId: string,
  estacionId: string,
  cambio: { readonly nombre?: string; readonly color?: string; readonly orden?: number; readonly activa?: false },
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('estaciones_preparacion')
    .set({ ...cambio, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', estacionId)
    .execute();
}

/** De quién son estas categorías desde ahora. Nula: de la general. El nombre y el color, para el motor viejo. */
export async function asignarCategorias(
  tx: Transaccion,
  organizacionId: string,
  categorias: readonly string[],
  estacionId: string | null,
  ahora: Date,
): Promise<number> {
  if (categorias.length === 0) return 0;
  const { numAffectedRows } = await sql`
    update categorias k
       set estacion_preparacion_id = e.id, estacion_nombre = e.nombre, estacion_color = e.color, updated_at = ${ahora}
      from (select 1) uno left join estaciones_preparacion e
        on e.organizacion_id = ${organizacionId} and e.id = ${estacionId}
     where k.organizacion_id = ${organizacionId} and k.id = any(${[...categorias]}::uuid[])
       and k.activa and k.tipo = 'producto'
  `.execute(tx);
  return Number(numAffectedRows ?? 0n);
}

/** Las categorías que hoy prepara una estación por elección suya. */
export async function categoriasDe(
  tx: Transaccion,
  organizacionId: string,
  estacionId: string,
): Promise<readonly string[]> {
  const filas = await tx
    .selectFrom('categorias')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('estacion_preparacion_id', '=', estacionId)
    .orderBy('id')
    .execute();
  return filas.map(({ id }) => id);
}
