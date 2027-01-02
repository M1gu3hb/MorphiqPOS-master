import { sql, type UpdateObject } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Esquema } from '../esquema.ts';
import { MEDIDAS, PESO, PRECIO, seAgoto, type MedidaGuardada, type PesoGuardado } from './carta.ts';

/** La carta por dentro: los platillos con todo lo que se edita de ellos, y a cómo estaban. */

export type Area = 'cocina' | 'barra' | 'ambos' | 'ninguno';

export type { MedidaGuardada, PesoGuardado };

export interface PlatilloGuardado {
  readonly id: string;
  readonly nombre: string;
  readonly descripcion: string | null;
  /** La dirección de su foto. */
  readonly foto: string | null;
  readonly seccionId: string;
  readonly activo: boolean;
  /** Por pieza, o por kilo o litro. */
  readonly precioCentavos: bigint;
  readonly agotado: boolean;
  readonly enPuntoDeVenta: boolean;
  readonly enPortal: boolean;
  /** Nulo: donde se vea en el punto de venta. */
  readonly enParaLlevar: boolean | null;
  readonly area: Area;
  readonly estacionId: string | null;
  readonly marcas: readonly string[];
  /** Nulo: por pieza. */
  readonly peso: PesoGuardado | null;
  readonly medidas: readonly MedidaGuardada[];
  readonly grupoIds: readonly string[];
  readonly version: number;
}

/** La consulta, sin correrla: de aquí sale también su versión (`version-de-carta.ts`). */
export const losPlatillos = (organizacionId: string, ahora: Date, cuales: string[] | null = null) => sql<PlatilloGuardado>`
    select p.id, p.nombre, p.descripcion, p.imagen_url as foto, p.categoria_id as "seccionId", p.activo,
           ${PRECIO} as "precioCentavos",
           ${seAgoto(ahora)} as agotado,
           p.visible_en_pos as "enPuntoDeVenta", p.visible_en_menu_digital as "enPortal",
           p.visible_para_llevar as "enParaLlevar", p.area_preparacion as area,
           e.id as "estacionId", to_jsonb(p.marcas) as marcas,
           ${PESO} as peso, ${MEDIDAS} as medidas,
           (select coalesce(jsonb_agg(pm.modificador_id order by pm.orden, g.nombre), '[]')
              from producto_modificadores pm join modificadores g on g.id = pm.modificador_id and g.activo
             where pm.producto_id = p.id) as "grupoIds",
           p.version
      from productos p
      join categorias k on k.id = p.categoria_id and k.organizacion_id = p.organizacion_id
      left join estaciones_preparacion e on e.id = p.estacion_preparacion_id and e.activa
     where p.organizacion_id = ${organizacionId} and p.destino = 'venta'
       and p.tipo_venta in ('precio_fijo', 'variable_medida') and coalesce(p.unidad_variable, 'kg') <> 'm'
       and (${cuales}::uuid[] is null or p.id = any(${cuales}::uuid[]))
     order by k.orden, k.nombre, p.orden_en_categoria nulls last, p.nombre, p.id
  `;

/**
 * Los platillos de la carta, en el orden en que se ven. Sólo lo que se vende por pieza o por peso: los contenedores,
 * servicios y paquetes son de otros giros.
 */
export async function leerPlatillos(
  tx: Transaccion,
  organizacionId: string,
  ahora: Date,
  ids: readonly string[] | null = null,
): Promise<readonly PlatilloGuardado[]> {
  const { rows } = await losPlatillos(organizacionId, ahora, ids as string[] | null).execute(tx);
  return rows;
}

/** Cómo se llaman, también los que ya se quitaron: con esto se sabe si un premio dice un platillo. */
export async function nombresDeLaCarta(tx: Transaccion, organizacionId: string): Promise<readonly string[]> {
  const filas = await tx
    .selectFrom('productos')
    .select('nombre')
    .where('organizacion_id', '=', organizacionId)
    .where('destino', '=', 'venta')
    .execute();
  return filas.map(({ nombre }) => nombre);
}

/** Aparta los platillos hasta que esto termine, siempre en el mismo orden. */
export async function apartarPlatillos(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .selectFrom('productos')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .orderBy('id')
    .forUpdate()
    .execute();
}

export interface SeccionGuardada {
  readonly id: string;
  readonly nombre: string;
  /** La suya si sigue activa; si no, la general. */
  readonly estacionId: string;
}

export const lasSecciones = (organizacionId: string) => sql<SeccionGuardada>`
    select k.id, k.nombre, e.id as "estacionId"
      from categorias k
      join lateral (
        select e.id from estaciones_preparacion e
         where e.organizacion_id = k.organizacion_id and e.activa and (e.id = k.estacion_preparacion_id or e.es_general)
         order by (e.id = k.estacion_preparacion_id) desc nulls last limit 1
      ) e on true
     where k.organizacion_id = ${organizacionId} and k.tipo = 'producto' and k.activa
     order by k.orden, k.nombre
  `;

export async function leerSecciones(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly SeccionGuardada[]> {
  const { rows } = await lasSecciones(organizacionId).execute(tx);
  return rows;
}

/** Aparta una parte de la carta: así dos que la ordenan o le agregan no se pisan. */
export async function apartarSeccion(
  tx: Transaccion,
  organizacionId: string,
  seccionId: string,
): Promise<boolean> {
  const suya = await tx
    .selectFrom('categorias')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', seccionId)
    .where('tipo', '=', 'producto')
    .where('activa', '=', true)
    .forUpdate()
    .executeTakeFirst();
  return suya !== undefined;
}

export const lasEstaciones = (organizacionId: string) => sql<{ readonly id: string; readonly nombre: string }>`
    select id, nombre from estaciones_preparacion
     where organizacion_id = ${organizacionId} and activa
     order by es_general desc, orden, nombre
  `;

export async function leerEstaciones(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly { readonly id: string; readonly nombre: string }[]> {
  const { rows } = await lasEstaciones(organizacionId).execute(tx);
  return rows;
}

/** ¿Ya se vende otro con ese nombre en esa parte de la carta? */
export async function hayOtroLlamado(
  tx: Transaccion,
  organizacionId: string,
  { nombre, seccionId, menos }: { readonly nombre: string; readonly seccionId: string; readonly menos: string | null },
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from productos
     where organizacion_id = ${organizacionId} and categoria_id = ${seccionId} and activo
       and public.clave_texto(nombre) = public.clave_texto(${nombre}) and id is distinct from ${menos}::uuid limit 1
  `.execute(tx);
  return rows.length > 0;
}

export async function crearPlatillo(
  tx: Transaccion,
  organizacionId: string,
  datos: {
    readonly nombre: string;
    readonly precio: bigint;
    readonly seccionId: string;
    readonly area: Area;
    readonly estacionId: string | null;
    readonly enPuntoDeVenta: boolean;
    readonly enPortal: boolean;
    readonly enParaLlevar: boolean | null;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('productos')
    .values({
      organizacion_id: organizacionId,
      categoria_id: datos.seccionId,
      nombre: datos.nombre,
      precio_venta_centavos: datos.precio,
      costo_unitario_centavos: 0n,
      area_preparacion: datos.area,
      estacion_preparacion_id: datos.estacionId,
      estrategia_consumo: 'ninguno',
      visible_en_pos: datos.enPuntoDeVenta,
      visible_en_menu_digital: datos.enPortal,
      visible_para_llevar: datos.enParaLlevar,
      // Al final de su parte de la carta.
      orden_en_categoria: sql<number>`(select coalesce(max(o.orden_en_categoria) + 1, 0) from productos o
        where o.organizacion_id = ${organizacionId} and o.categoria_id = ${datos.seccionId})`,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export interface CambioDePlatillo {
  readonly nombre?: string | undefined;
  readonly descripcion?: string | null | undefined;
  readonly foto?: string | null | undefined;
  readonly seccionId?: string | undefined;
  readonly estacionId?: string | null | undefined;
  readonly area?: Area | undefined;
  readonly marcas?: readonly string[] | undefined;
  readonly enPuntoDeVenta?: boolean | undefined;
  readonly enPortal?: boolean | undefined;
  readonly enParaLlevar?: boolean | undefined;
  readonly activo?: boolean | undefined;
  /** Cómo se vende. Nulo: por pieza. */
  readonly peso?: PesoGuardado | null | undefined;
}

/** Entre cuánto se divide lo guardado para que quede en kilos o litros. El motor viejo también aceptaba gramos. */
const A_GRANDE = sql`case when unidad_variable in ('g', 'ml') then 1000 else 1 end`;

const comoSeVende = (peso: PesoGuardado | null): UpdateObject<Esquema, 'productos'> => {
  if (peso === null) {
    return {
      tipo_venta: 'precio_fijo',
      unidad_variable: null,
      precio_por_unidad_variable_centavos: null,
      cantidad_minima_variable: null,
      cantidad_maxima_variable: null,
      incremento_variable: null,
      presets_variable: null,
    };
  }
  const minimo = sql<string>`${peso.minimo}::numeric / 1000`;
  return {
    tipo_venta: 'variable_medida',
    unidad_variable: peso.unidad === 'g' ? 'kg' : 'l',
    precio_por_unidad_variable_centavos: sql<bigint>`precio_venta_centavos`,
    cantidad_minima_variable: minimo,
    cantidad_maxima_variable: sql<string | null>`case when cantidad_maxima_variable is not null
      then greatest(cantidad_maxima_variable / ${A_GRANDE}, ${minimo}) end`,
    incremento_variable: sql<string | null>`incremento_variable / ${A_GRANDE}`,
    presets_variable: sql`(select coalesce(jsonb_agg(x::numeric / 1000), '[]') from unnest(${[...peso.sugeridas]}::text[]) x)`,
  };
};

/** Escribe lo que cambió y sube su versión. El precio va aparte, en `ponerPrecios`. */
export async function cambiarPlatillo(
  tx: Transaccion,
  organizacionId: string,
  id: string,
  { peso, ...uno }: CambioDePlatillo,
): Promise<void> {
  await tx
    .updateTable('productos')
    .set({
      ...(uno.nombre !== undefined && { nombre: uno.nombre }),
      ...(uno.descripcion !== undefined && { descripcion: uno.descripcion }),
      ...(uno.foto !== undefined && { imagen_url: uno.foto }),
      ...(uno.seccionId !== undefined && { categoria_id: uno.seccionId }),
      ...(uno.estacionId !== undefined && { estacion_preparacion_id: uno.estacionId }),
      ...(uno.area !== undefined && { area_preparacion: uno.area }),
      ...(uno.marcas !== undefined && { marcas: [...uno.marcas] }),
      ...(uno.enPuntoDeVenta !== undefined && { visible_en_pos: uno.enPuntoDeVenta }),
      ...(uno.enPortal !== undefined && { visible_en_menu_digital: uno.enPortal }),
      ...(uno.enParaLlevar !== undefined && { visible_para_llevar: uno.enParaLlevar }),
      ...(uno.activo !== undefined && { activo: uno.activo }),
      ...(peso !== undefined && comoSeVende(peso)),
    })
    .set((eb) => ({ version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .execute();
}

/**
 * Los precios de varios, de una vez: cada cambio a la carta rehace el buscador del motor viejo. Lo que va por peso lo
 * guarda en dos lugares, y queda en kilos o litros.
 */
export async function ponerPrecios(
  tx: Transaccion,
  organizacionId: string,
  precios: readonly { readonly id: string; readonly precio: bigint }[],
): Promise<void> {
  await sql`
    update productos p
       set precio_venta_centavos = x.precio, version = p.version + 1,
           precio_por_unidad_variable_centavos = case when p.tipo_venta = 'variable_medida' then x.precio end,
           cantidad_minima_variable = p.cantidad_minima_variable / ${A_GRANDE},
           cantidad_maxima_variable = p.cantidad_maxima_variable / ${A_GRANDE},
           incremento_variable = p.incremento_variable / ${A_GRANDE},
           presets_variable = case when p.unidad_variable in ('g', 'ml')
             then (select coalesce(jsonb_agg(uno::numeric / 1000), '[]') from jsonb_array_elements_text(p.presets_variable) uno)
             else p.presets_variable end,
           unidad_variable = case p.unidad_variable when 'g' then 'kg' when 'ml' then 'l' else p.unidad_variable end
      from unnest(${precios.map((uno) => uno.id)}::uuid[], ${precios.map((uno) => String(uno.precio))}::bigint[]) as x (id, precio)
     where p.id = x.id and p.organizacion_id = ${organizacionId}
  `.execute(tx);
}

/** Deja esas medidas, en ese orden. Las que ya no van se apagan: hay cuentas que las nombran. */
export async function ponerMedidas(
  tx: Transaccion,
  organizacionId: string,
  productoId: string,
  medidas: readonly MedidaGuardada[],
): Promise<void> {
  // Primero se apagan todas: dos pueden intercambiar su nombre.
  await tx
    .updateTable('producto_medidas')
    .set({ activa: false })
    .where('organizacion_id', '=', organizacionId)
    .where('producto_id', '=', productoId)
    .where('activa', '=', true)
    .execute();
  for (const [orden, una] of medidas.entries()) {
    const datos = { nombre: una.nombre, precio_centavos: BigInt(una.precioCentavos), receta_pb: una.recetaPb, orden };
    await tx
      .insertInto('producto_medidas')
      .values({ id: una.id, organizacion_id: organizacionId, producto_id: productoId, ...datos })
      .onConflict((oc) => oc.column('id').doUpdateSet({ ...datos, activa: true }))
      .execute();
  }
}

/** De esos ids de medida, los que ya son de otro platillo. */
export async function medidasDeOtro(
  tx: Transaccion,
  productoId: string,
  ids: readonly string[],
): Promise<boolean> {
  if (ids.length === 0) return false;
  const ajena = await tx
    .selectFrom('producto_medidas')
    .select('id')
    .where('id', 'in', [...ids])
    .where('producto_id', '<>', productoId)
    .limit(1)
    .executeTakeFirst();
  return ajena !== undefined;
}

export async function ordenarPlatillos(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
): Promise<void> {
  await sql`
    update productos p set orden_en_categoria = x.lugar - 1
      from unnest(${[...ids]}::uuid[]) with ordinality as x (id, lugar)
     where p.id = x.id and p.organizacion_id = ${organizacionId}
  `.execute(tx);
}

export interface PrecioCambiado {
  readonly productoId: string;
  readonly medidaId: string | null;
  readonly antes: bigint;
  readonly ahora: bigint;
}

export async function anotarPrecios(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string | null,
  cambios: readonly PrecioCambiado[],
  ahora: Date,
): Promise<void> {
  if (cambios.length === 0) return;
  await tx
    .insertInto('precios_cambiados')
    .values(
      cambios.map((uno) => ({
        organizacion_id: organizacionId,
        operacion_id: operacionId,
        producto_id: uno.productoId,
        medida_id: uno.medidaId,
        antes_centavos: uno.antes,
        ahora_centavos: uno.ahora,
        created_at: ahora,
      })),
    )
    .execute();
}

export async function preciosDeLaOperacion(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<readonly PrecioCambiado[]> {
  return tx
    .selectFrom('precios_cambiados')
    .select([
      'producto_id as productoId',
      'medida_id as medidaId',
      'antes_centavos as antes',
      'ahora_centavos as ahora',
    ])
    .where('organizacion_id', '=', organizacionId)
    .where('operacion_id', '=', operacionId)
    .orderBy('producto_id')
    .execute();
}

export async function ponerPreciosDeMedida(
  tx: Transaccion,
  organizacionId: string,
  precios: readonly { readonly id: string; readonly precio: bigint }[],
): Promise<void> {
  if (precios.length === 0) return;
  await sql`
    update producto_medidas m set precio_centavos = x.precio
      from unnest(${precios.map((uno) => uno.id)}::uuid[], ${precios.map((uno) => String(uno.precio))}::bigint[]) as x (id, precio)
     where m.id = x.id and m.organizacion_id = ${organizacionId}
  `.execute(tx);
}

/** A cómo estaba antes del último cambio que sigue en pie. */
export async function precioAnterior(
  tx: Transaccion,
  organizacionId: string,
  productoId: string,
): Promise<{ readonly centavos: bigint; readonly hasta: Date } | undefined> {
  const { rows } = await sql<{ centavos: bigint; hasta: Date }>`
    select c.antes_centavos as centavos, c.created_at as hasta
      from precios_cambiados c
     where c.organizacion_id = ${organizacionId} and c.producto_id = ${productoId} and c.medida_id is null
       and not exists (select 1 from operaciones d where d.deshace_id = c.operacion_id)
     order by c.created_at desc limit 1
  `.execute(tx);
  return rows[0];
}

/** Cuántas piezas se han vendido de uno desde un momento. */
export async function vendidosDesde(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  productoId: string,
  desde: Date,
): Promise<number> {
  const { rows } = await sql<{ piezas: number }>`
    select coalesce(sum(l.cantidad), 0)::float8 as piezas
      from orden_lineas l
      join ordenes o on o.id = l.orden_id and o.sucursal_id = ${sucursalId} and o.estado <> 'cancelada'
     where o.organizacion_id = ${organizacionId} and l.producto_id = ${productoId}
       and l.anulada_en is null and l.created_at >= ${desde}
  `.execute(tx);
  return rows[0]?.piezas ?? 0;
}

/** Cuándo empieza el siguiente día de trabajo: hasta ahí dura lo que se agotó. */
export async function finDelDia(
  tx: Transaccion,
  { hoy, zona, horaCambio }: { readonly hoy: string; readonly zona: string; readonly horaCambio: string },
): Promise<Date> {
  const { rows } = await sql<{ fin: Date }>`
    select ((${hoy}::date + 1) + ${horaCambio}::time) at time zone ${zona} as fin
  `.execute(tx);
  if (rows[0] === undefined) throw new Error('No se pudo saber cuándo termina el día.');
  return rows[0].fin;
}

/**
 * Cuáles de esos platillos y opciones ya se acabaron. Los aparta mientras tanto: si alguien los está agotando, se espera a ver
 * cómo quedan, y quien llegue después espera a que esto termine.
 */
export async function losAgotados(
  tx: Transaccion,
  organizacionId: string,
  { platillos, opciones }: { readonly platillos: readonly string[]; readonly opciones: readonly string[] },
  ahora: Date,
): Promise<ReadonlySet<string>> {
  interface Fila {
    readonly id: string;
    readonly agotado: boolean;
  }
  const productos = await sql<Fila>`
    select p.id, coalesce(p.agotado_hasta > ${ahora}, false) as agotado
      from productos p
     where p.organizacion_id = ${organizacionId} and p.id = any(${[...platillos]}::uuid[])
     order by p.id for share
  `.execute(tx);
  const elegidas = await sql<Fila>`
    select o.id, coalesce(o.agotada_hasta > ${ahora}, false) as agotado
      from modificador_opciones o join modificadores g on g.id = o.modificador_id
     where g.organizacion_id = ${organizacionId} and o.id = any(${[...opciones]}::uuid[])
     order by o.id for share of o
  `.execute(tx);
  return new Set([...productos.rows, ...elegidas.rows].filter(({ agotado }) => agotado).map(({ id }) => id));
}

/** Marca un platillo, o una opción, como agotado hasta ese momento. Nulo: ya hay. Falso: ya no existe. */
export async function agotar(
  tx: Transaccion,
  organizacionId: string,
  { tipo, id }: { readonly tipo: 'platillo' | 'opcion'; readonly id: string },
  hasta: Date | null,
): Promise<boolean> {
  const { rows } =
    tipo === 'platillo'
      ? await sql`
          update productos set agotado_hasta = ${hasta}
           where id = ${id} and organizacion_id = ${organizacionId} and activo returning id`.execute(tx)
      : await sql`
          update modificador_opciones o set agotada_hasta = ${hasta}
            from modificadores g
           where o.id = ${id} and g.id = o.modificador_id and g.organizacion_id = ${organizacionId}
             and g.activo and o.activa returning o.id`.execute(tx);
  return rows.length > 0;
}
