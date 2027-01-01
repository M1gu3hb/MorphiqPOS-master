import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Los grupos de opciones: se escriben una vez y los usan varios platillos. */

export interface OpcionGuardada {
  readonly id: string;
  readonly nombre: string;
  readonly precioCentavos: number;
  readonly agotada: boolean;
  readonly gasta: readonly { readonly insumoId: string; readonly cantidad: string }[];
}

export interface GrupoGuardado {
  readonly id: string;
  readonly nombre: string;
  readonly minimo: number;
  readonly maximo: number | null;
  readonly version: number;
  readonly opciones: readonly OpcionGuardada[];
  readonly loUsan: readonly { readonly id: string; readonly nombre: string }[];
}

/** La consulta, sin correrla: de aquí sale también su versión (`version-de-carta.ts`). */
export const losGrupos = (organizacionId: string, ahora: Date, cuales: string[] | null = null) => sql<GrupoGuardado>`
    select g.id, g.nombre, g.version,
           greatest(coalesce(g.minimo_elecciones, 0), g.obligatorio::int) as minimo,
           case when g.tipo = 'unica' then 1 else g.maximo_elecciones end as maximo,
           (select coalesce(jsonb_agg(jsonb_build_object(
                     'id', o.id, 'nombre', o.nombre,
                     'precioCentavos', case when o.delta_precio_centavos <> 0 then o.delta_precio_centavos
                                            else o.precio_extra_centavos end,
                     'agotada', coalesce(o.agotada_hasta > ${ahora}, false),
                     'gasta', (select coalesce(jsonb_agg(jsonb_build_object(
                                        'insumoId', s.insumo_id, 'cantidad', trim_scale(s.cantidad)::text)
                                        order by i.nombre), '[]')
                                 from opcion_gasta s join insumos i on i.id = s.insumo_id
                                where s.opcion_id = o.id)) order by o.orden, o.nombre), '[]')
              from modificador_opciones o where o.modificador_id = g.id and o.activa) as opciones,
           (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre) order by p.nombre), '[]')
              from producto_modificadores pm join productos p on p.id = pm.producto_id and p.activo
             where pm.modificador_id = g.id) as "loUsan"
      from modificadores g
     where g.organizacion_id = ${organizacionId} and g.activo and (${cuales}::uuid[] is null or g.id = any(${cuales}::uuid[]))
     order by public.clave_texto(g.nombre), g.id
  `;

export async function leerGrupos(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
  ids: readonly string[] | null = null,
): Promise<readonly GrupoGuardado[]> {
  const { rows } = await losGrupos(organizacionId, ahora, ids as string[] | null).execute(tx);
  return rows;
}

/**
 * Aparta unos grupos hasta que esto termine, siempre en el mismo orden. Van después de los platillos. Sin ids, todos los
 * del negocio: quien cambia uno necesita quietos a los demás que llevan sus platillos.
 */
export async function apartarGrupos(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[] | null = null,
): Promise<void> {
  const cuales = ids as string[] | null;
  await sql`
    select id from modificadores
     where organizacion_id = ${organizacionId} and (${cuales}::uuid[] is null or id = any(${cuales}::uuid[]))
     order by id for update
  `.execute(tx);
}

export interface GrupoNuevo {
  readonly nombre: string;
  readonly minimo: number;
  readonly maximo: number | null;
}

const columnas = ({ nombre, minimo, maximo }: GrupoNuevo) => ({
  nombre,
  // El motor viejo sólo entiende «una o varias» y «obligatorio»: se le escribe lo mismo en sus palabras.
  tipo: maximo === 1 ? 'unica' : 'multiple',
  obligatorio: minimo > 0,
  minimo_elecciones: minimo === 0 ? null : minimo,
  maximo_elecciones: maximo,
});

export async function crearGrupo(tx: Transaccion, organizacionId: string, datos: GrupoNuevo): Promise<string> {
  const { id } = await tx
    .insertInto('modificadores')
    .values({ organizacion_id: organizacionId, ...columnas(datos) })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export async function cambiarGrupo(
  tx: Transaccion,
  organizacionId: string,
  id: string,
  datos: GrupoNuevo,
): Promise<void> {
  await tx
    .updateTable('modificadores')
    .set(columnas(datos))
    .set((eb) => ({ version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .execute();
}

/** Lo saca de la biblioteca. Sus platillos lo siguen teniendo anotado: ya no lo preguntan, y si regresa, vuelve a su lugar. */
export async function quitarGrupo(tx: Transaccion, organizacionId: string, id: string, ahora: Date): Promise<void> {
  await tx
    .updateTable('modificadores')
    .set((eb) => ({ activo: false, quitado_en: ahora, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .execute();
}

/** Lo regresa. Falso: no se había quitado. */
export async function regresarGrupo(tx: Transaccion, organizacionId: string, id: string): Promise<boolean> {
  const hecho = await tx
    .updateTable('modificadores')
    .set((eb) => ({ activo: true, quitado_en: null, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .where('activo', '=', false)
    .where('quitado_en', 'is not', null)
    .executeTakeFirst();
  return hecho.numUpdatedRows > 0n;
}

/** Los que se quitaron y pueden regresar, el último primero. */
export const losQuitados = (organizacionId: string) => sql<{ readonly id: string; readonly nombre: string }>`
    select id, nombre from modificadores
     where organizacion_id = ${organizacionId} and not activo and quitado_en is not null
     order by quitado_en desc, id
  `;

export async function leerQuitados(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly { readonly id: string; readonly nombre: string }[]> {
  const { rows } = await losQuitados(organizacionId).execute(tx);
  return rows;
}

/** ¿Alguna de ésas ya es de otro grupo? */
export async function opcionesDeOtro(
  tx: Transaccion,
  grupoId: string | null,
  ids: readonly string[],
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from modificador_opciones
     where id = any(${[...ids]}::uuid[]) and modificador_id is distinct from ${grupoId}::uuid limit 1
  `.execute(tx);
  return rows.length > 0;
}

/** Deja esas opciones, en ese orden, con lo que gasta cada una. Las que ya no van se apagan. */
export async function ponerOpciones(
  tx: Transaccion,
  organizacionId: string,
  grupoId: string,
  opciones: readonly Omit<OpcionGuardada, 'agotada'>[],
): Promise<void> {
  await tx
    .updateTable('modificador_opciones')
    .set({ activa: false })
    .where('modificador_id', '=', grupoId)
    .where('activa', '=', true)
    .execute();
  for (const [orden, una] of opciones.entries()) {
    const precio = BigInt(una.precioCentavos);
    const datos = {
      nombre: una.nombre,
      orden,
      precio_extra_centavos: precio > 0n ? precio : 0n,
      delta_precio_centavos: precio < 0n ? precio : 0n,
    };
    await tx
      .insertInto('modificador_opciones')
      .values({ id: una.id, modificador_id: grupoId, activa: true, ...datos })
      .onConflict((oc) => oc.column('id').doUpdateSet({ ...datos, activa: true }))
      .execute();
    await tx.deleteFrom('opcion_gasta').where('opcion_id', '=', una.id).execute();
    if (una.gasta.length === 0) continue;
    await tx
      .insertInto('opcion_gasta')
      .values(
        una.gasta.map(({ insumoId, cantidad }) => ({
          organizacion_id: organizacionId,
          opcion_id: una.id,
          insumo_id: insumoId,
          cantidad,
        })),
      )
      .execute();
  }
}

/** Lo que se agotó en unas opciones sigue agotado en su copia, y hasta la misma hora. */
export async function copiarLoAgotado(
  tx: Transaccion,
  pares: readonly { readonly de: string; readonly a: string }[],
): Promise<void> {
  await sql`
    update modificador_opciones o set agotada_hasta = era.agotada_hasta
      from unnest(${pares.map((uno) => uno.de)}::uuid[], ${pares.map((uno) => uno.a)}::uuid[]) as x (de, a)
      join modificador_opciones era on era.id = x.de
     where o.id = x.a and era.agotada_hasta is not null
  `.execute(tx);
}

/** Los grupos de un platillo, en el orden en que se preguntan. */
export async function ponerGrupos(
  tx: Transaccion,
  organizacionId: string,
  productoId: string,
  grupoIds: readonly string[],
): Promise<void> {
  await tx
    .deleteFrom('producto_modificadores')
    .where('organizacion_id', '=', organizacionId)
    .where('producto_id', '=', productoId)
    .execute();
  if (grupoIds.length === 0) return;
  await tx
    .insertInto('producto_modificadores')
    .values(
      grupoIds.map((modificador_id, orden) => ({
        organizacion_id: organizacionId,
        producto_id: productoId,
        modificador_id,
        orden,
      })),
    )
    .execute();
}
