import type { CartaEnPantalla } from '@morphiqpos/contracts';
import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { LA_QUE_PREPARA } from './estaciones.ts';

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

export interface MedidaGuardada {
  readonly id: string;
  readonly nombre: string;
  readonly precioCentavos: number;
  readonly recetaPb: number;
}

/** Cómo se vende por peso, en gramos o mililitros enteros. */
export interface PesoGuardado {
  readonly unidad: 'g' | 'ml';
  readonly minimo: string;
  readonly sugeridas: readonly string[];
}

export interface PlatilloDeCarta {
  readonly id: string;
  readonly nombre: string;
  /** Por pieza, o por kilo o litro. */
  readonly precioCentavos: bigint;
  /** Nulo: por pieza. */
  readonly peso: PesoGuardado | null;
  readonly medidas: readonly MedidaGuardada[];
  readonly costoCentavos: bigint;
  readonly area: string;
  readonly agotado: boolean;
  readonly grupos: readonly GrupoDeOpciones[];
}

/** El precio de una opción: el que suma o resta y, si no tiene, el extra de siempre. */
const PRECIO_DE_OPCION = sql.raw(
  'case when o.delta_precio_centavos <> 0 then o.delta_precio_centavos else o.precio_extra_centavos end',
);

/** De lo guardado, en kilos o litros, a gramos o mililitros. */
const EN_CHICO = sql.raw(`case when p.unidad_variable in ('kg', 'l') then 1000 else 1 end`);

/** El de una pieza, un kilo o un litro. */
export const PRECIO = sql.raw(`case when p.tipo_venta = 'variable_medida'
  then p.precio_por_unidad_variable_centavos * case when p.unidad_variable in ('g', 'ml') then 1000 else 1 end
  else p.precio_venta_centavos end`);

export const PESO = sql`case when p.tipo_venta = 'variable_medida' then jsonb_build_object(
  'unidad', case when p.unidad_variable in ('kg', 'g') then 'g' else 'ml' end,
  'minimo', trim_scale(coalesce(p.cantidad_minima_variable * ${EN_CHICO}, 1))::text,
  'sugeridas', (select coalesce(jsonb_agg(trim_scale(x::numeric * ${EN_CHICO})::text order by x::numeric), '[]')
                  from jsonb_array_elements_text(coalesce(p.presets_variable, '[]')) x)) end`;

const medidasCon = (mas: string) => sql.raw(`(
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'precioCentavos', m.precio_centavos
                                               ${mas}) order by m.orden, m.created_at), '[]')
    from producto_medidas m where m.producto_id = p.id and m.activa)`);
export const MEDIDAS = medidasCon(`, 'recetaPb', m.receta_pb`);
/** Cuánta receta lleva cada una es del negocio: a quien pide o cocina no se le manda. */
export const MEDIDAS_A_LA_VISTA = medidasCon('');

/** En una mesa se ofrece lo de Orden; en un pedido para llevar, lo suyo. */
export type DondeSePide = 'orden' | 'llevar';

const SE_VE: Readonly<Record<DondeSePide, string>> = {
  orden: 'p.visible_en_pos',
  llevar: 'coalesce(p.visible_para_llevar, p.visible_en_pos)',
};

/** Por pieza o por peso. Por metro, por copa o en paquete es de otros giros. */
const sePuedePedir = (donde: DondeSePide) => sql.raw(`p.activo and ${SE_VE[donde]} and p.destino = 'venta'
  and p.tipo_venta in ('precio_fijo', 'variable_medida') and coalesce(p.unidad_variable, 'kg') <> 'm'`);

/** Con las que se agotaron hoy no se puede contar: ni se piden ni completan un grupo. */
export const gruposDe = (ahora: Date) => sql`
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
  donde: DondeSePide = 'orden',
): Promise<readonly PlatilloDeCarta[]> {
  if (ids.length === 0) return [];
  const { rows } = await sql<PlatilloDeCarta>`
    select p.id, p.nombre, ${PRECIO} as "precioCentavos", ${PESO} as peso, ${MEDIDAS} as medidas,
           p.costo_unitario_centavos as "costoCentavos",
           p.area_preparacion as area, ${seAgoto(ahora)} as agotado,
           ${gruposDe(ahora)} as grupos
      from productos p
     where p.organizacion_id = ${organizacionId} and p.id = any(${ids}::uuid[])
       and ${sePuedePedir(donde)}
  `.execute(tx);
  return rows;
}

const laCarta = (organizacionId: string, ahora: Date, donde: DondeSePide): RawBuilder<CartaEnPantalla> => sql`
    select coalesce(json_agg(json_build_object(
             'id', c.id, 'nombre', c.nombre, 'platillos', c.platillos) order by c.orden, c.nombre), '[]')
           as categorias
      from (
        select k.id, k.nombre, k.orden, json_agg(json_build_object(
                 'id', p.id, 'nombre', p.nombre, 'descripcion', p.descripcion, 'foto', p.imagen_url,
                 'precioCentavos', ${PRECIO}, 'medidas', ${MEDIDAS_A_LA_VISTA},
                 'vende', coalesce('{"tipo": "peso"}'::jsonb || (${PESO}), '{"tipo": "pieza"}'),
                 'agotado', ${seAgoto(ahora)},
                 'grupos', ${gruposDe(ahora)}
               ) order by p.orden_en_categoria nulls last, p.nombre, p.id) as platillos
          from categorias k
          join productos p on p.categoria_id = k.id and p.organizacion_id = k.organizacion_id
         where k.organizacion_id = ${organizacionId} and k.activa and k.tipo = 'producto'
           and ${sePuedePedir(donde)}
         group by k.id
      ) c
  `;

/** La carta completa, por categorías. */
export async function leerCarta(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
  donde: DondeSePide = 'orden',
): Promise<CartaEnPantalla> {
  const { rows } = await laCarta(organizacionId, ahora, donde).execute(tx);
  return rows[0] ?? { categorias: [] };
}

/** Cambia si cambia algo de ella. La saca la base: así se pregunta en cada vuelta sin que la carta salga de ahí. */
export async function versionDeCarta(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
  donde: DondeSePide = 'orden',
): Promise<string> {
  const { rows } = await sql<{ version: string }>`
    select md5(c.categorias::text) as version from (${laCarta(organizacionId, ahora, donde)}) c`.execute(tx);
  return rows[0]?.version ?? '';
}

export interface EstacionDeCocina {
  readonly id: string;
  readonly nombre: string;
  readonly color: string;
}

/** Dónde se prepara cada producto. */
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
      join lateral ${LA_QUE_PREPARA} e on true
     where p.organizacion_id = ${organizacionId} and p.id = any(${productoIds}::uuid[])
  `.execute(tx);
  return new Map(rows.map(({ productoId, ...estacion }) => [productoId, estacion]));
}
