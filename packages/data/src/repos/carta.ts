import type { CartaEnPantalla } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** La carta: lo que se puede pedir, con sus opciones y la estación que lo prepara. */

export interface OpcionDeCarta {
  readonly id: string;
  readonly nombre: string;
  readonly precioCentavos: number;
}

export interface GrupoDeOpciones {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: 'unica' | 'multiple';
  readonly obligatorio: boolean;
  readonly minimo: number | null;
  readonly maximo: number | null;
  readonly opciones: readonly OpcionDeCarta[];
}

export interface PlatilloDeCarta {
  readonly id: string;
  readonly nombre: string;
  readonly precioCentavos: bigint;
  readonly costoCentavos: bigint;
  readonly tipoVenta: string;
  readonly area: string;
  readonly agotado: boolean;
  readonly grupos: readonly GrupoDeOpciones[];
}

/** El precio de una opción: el que suma o resta y, si no tiene, el extra de siempre. */
const PRECIO_DE_OPCION = sql.raw(
  'case when o.delta_precio_centavos <> 0 then o.delta_precio_centavos else o.precio_extra_centavos end',
);

/** Con las que se agotaron hoy no se puede contar: ni se piden ni completan un grupo. */
const gruposDe = (ahora: Date) => sql`
  (select coalesce(json_agg(json_build_object(
            'id', g.id, 'nombre', g.nombre, 'tipo', g.tipo, 'obligatorio', g.obligatorio,
            'minimo', g.minimo_elecciones, 'maximo', g.maximo_elecciones,
            'opciones', (select coalesce(json_agg(json_build_object(
                                  'id', o.id, 'nombre', o.nombre,
                                  'precioCentavos', ${PRECIO_DE_OPCION}) order by o.orden, o.nombre), '[]')
                           from modificador_opciones o
                          where o.modificador_id = g.id and o.activa
                            and coalesce(o.agotada_hasta <= ${ahora}, true))
          ) order by pm.orden, g.nombre), '[]')
     from producto_modificadores pm
     join modificadores g on g.id = pm.modificador_id and g.activo
                         and g.organizacion_id = pm.organizacion_id
    where pm.producto_id = p.id and pm.organizacion_id = p.organizacion_id)`;

/** Lo marcaron, o a un grupo obligatorio ya no le quedan opciones para elegir. */
export const seAgoto = (ahora: Date) => sql<boolean>`(
  coalesce(p.agotado_hasta > ${ahora}, false) or exists (
    select 1 from producto_modificadores pm
      join modificadores g on g.id = pm.modificador_id and g.activo
     where pm.producto_id = p.id and greatest(coalesce(g.minimo_elecciones, 0), g.obligatorio::int) > (
           select count(*) from modificador_opciones o
            where o.modificador_id = g.id and o.activa and coalesce(o.agotada_hasta <= ${ahora}, true))))`;

/** Los platillos pedidos que siguen en la carta. */
export async function leerPlatillos(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
  ahora: Date,
): Promise<readonly PlatilloDeCarta[]> {
  if (ids.length === 0) return [];
  const { rows } = await sql<PlatilloDeCarta>`
    select p.id, p.nombre, p.precio_venta_centavos as "precioCentavos",
           p.costo_unitario_centavos as "costoCentavos", p.tipo_venta as "tipoVenta",
           p.area_preparacion as area, ${seAgoto(ahora)} as agotado,
           ${gruposDe(ahora)} as grupos
      from productos p
     where p.organizacion_id = ${organizacionId} and p.id = any(${ids}::uuid[])
       and p.activo and p.visible_en_pos and p.destino = 'venta'
  `.execute(tx);
  return rows;
}

/** La carta completa, por categorías. */
export async function leerCarta(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
): Promise<CartaEnPantalla> {
  const { rows } = await sql<CartaEnPantalla>`
    select coalesce(json_agg(json_build_object(
             'id', c.id, 'nombre', c.nombre, 'platillos', c.platillos) order by c.orden, c.nombre), '[]')
           as categorias
      from (
        select k.id, k.nombre, k.orden, json_agg(json_build_object(
                 'id', p.id, 'nombre', p.nombre, 'descripcion', p.descripcion,
                 'precioCentavos', p.precio_venta_centavos,
                 'agotado', ${seAgoto(ahora)},
                 'grupos', ${gruposDe(ahora)}
               ) order by p.orden_en_categoria nulls last, p.nombre) as platillos
          from categorias k
          join productos p on p.categoria_id = k.id and p.organizacion_id = k.organizacion_id
         where k.organizacion_id = ${organizacionId} and k.activa and k.tipo = 'producto'
           and p.activo and p.visible_en_pos and p.destino = 'venta' and p.tipo_venta = 'precio_fijo'
         group by k.id
      ) c
  `.execute(tx);
  return rows[0] ?? { categorias: [] };
}

export interface EstacionDeCocina {
  readonly id: string;
  readonly nombre: string;
  readonly color: string;
}

/** Dónde se prepara cada producto: en su estación, en la de su categoría o, si no tienen, en la general. */
export async function estacionesDe(
  tx: Transaccion,
  organizacionId: string,
  productoIds: readonly string[],
): Promise<ReadonlyMap<string, EstacionDeCocina>> {
  if (productoIds.length === 0) return new Map();
  const { rows } = await sql<EstacionDeCocina & { readonly productoId: string }>`
    select p.id as "productoId", e.id, e.nombre, e.color
      from productos p
      left join categorias k on k.id = p.categoria_id and k.organizacion_id = p.organizacion_id
      join lateral (
        select * from estaciones_preparacion e
         where e.organizacion_id = p.organizacion_id and e.activa
           and (e.id in (p.estacion_preparacion_id, k.estacion_preparacion_id) or e.es_general)
         order by (e.id = p.estacion_preparacion_id) desc nulls last,
                  (e.id = k.estacion_preparacion_id) desc nulls last limit 1
      ) e on true
     where p.organizacion_id = ${organizacionId} and p.id = any(${productoIds}::uuid[])
  `.execute(tx);
  return new Map(rows.map(({ productoId, ...estacion }) => [productoId, estacion]));
}
