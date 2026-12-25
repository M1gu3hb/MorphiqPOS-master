import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/**
 * Lo que lleva cada platillo y cada preparación.
 *
 * Los insumos de un platillo están en `recetas`, que también lee el motor viejo; sus preparaciones, en
 * `receta_preparaciones`. En las dos, `cantidad` es de UNA porción.
 */

export type Cuando = 'siempre' | 'aqui' | 'llevar';

export interface RenglonGuardado {
  readonly id: string;
  readonly de: 'insumo' | 'preparacion';
  /** Del insumo o de la preparación. */
  readonly cosaId: string;
  /** De una porción si es de un platillo; de la tanda si es de una preparación. */
  readonly cantidad: string;
  /** Como se escribió, para todas las porciones de la receta. */
  readonly escrita: string;
  readonly mermaPb: number;
  readonly cuando: Cuando;
}

export interface PreparacionGuardada {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: string;
  readonly rinde: string;
  readonly version: number;
  readonly activa: boolean;
  readonly renglones: readonly RenglonGuardado[];
}

/** Con más, la división entre lo que queda no tiene sentido: sería tirarlo todo. */
const MERMA_MAXIMA = 9_900;

const CUANDO = sql`case
  when r.aplica_canal is null then 'siempre'
  when 'aqui' = any(r.aplica_canal) and r.aplica_canal && array['llevar', 'plataforma', 'anticipado'] then 'siempre'
  when 'aqui' = any(r.aplica_canal) then 'aqui'
  else 'llevar' end`;
const CANALES: Readonly<Record<Cuando, readonly string[] | null>> = {
  siempre: null,
  aqui: ['aqui'],
  llevar: ['llevar', 'plataforma', 'anticipado'],
};

/** Con receta escrita, manda la receta. */
const SIN_RECETA = sql.raw(`not exists (select 1 from recetas r where r.producto_id = p.id and r.activa)
  and not exists (select 1 from receta_preparaciones r where r.producto_id = p.id)`);

/**
 * Lo que el motor viejo vende por peso o por copa y descuenta un solo insumo. No tiene receta escrita: se lee como una de un
 * renglón, y no se guarda nada. Por peso es la de un kilo o un litro. Si sus unidades no se entienden, no sale: no se sabe.
 */
const porInsumoBase = (organizacionId: string) => sql`
  select x.producto_id, x.insumo_id, x.cantidad
    from (select p.id as producto_id, i.id as insumo_id, case
            when p.tipo_venta = 'variable_medida' and i.unidad_base =
                 case when p.unidad_variable in ('kg', 'g') then 'g' when p.unidad_variable in ('l', 'ml') then 'ml' end then 1000
            when p.tipo_venta = 'porcion_contenedor' and i.unidad_base = 'ml' then p.ml_por_porcion end as cantidad
            from productos p
            join insumos i on i.id = p.insumo_base_id and i.organizacion_id = p.organizacion_id
           where p.organizacion_id = ${organizacionId} and p.estrategia_consumo = 'insumo_base' and ${SIN_RECETA}) x
   where x.cantidad > 0`;

/** El de una pieza, un kilo, un litro o una copa: de lo mismo que es la receta. */
const PRECIO = sql<bigint>`(case p.tipo_venta
  when 'variable_medida' then p.precio_por_unidad_variable_centavos * case when p.unidad_variable in ('g', 'ml') then 1000 else 1 end
  when 'porcion_contenedor' then p.precio_por_porcion_centavos
  else p.precio_venta_centavos end)::bigint`;

/** Las recetas de los platillos, por platillo. Con `productoId`, sólo la suya. */
export async function leerRecetas(
  tx: Transaccion,
  organizacionId: string,
  productoIds: readonly string[] | null = null,
): Promise<ReadonlyMap<string, readonly RenglonGuardado[]>> {
  const { rows } = await sql<{ productoId: string; renglones: readonly RenglonGuardado[] }>`
    select x.producto_id as "productoId", jsonb_agg(x.renglon order by x.orden, x.creado, x.id) as renglones
      from (
        select r.producto_id, r.orden, r.created_at as creado, r.id, jsonb_build_object(
                 'id', r.id, 'de', 'insumo', 'cosaId', r.insumo_id, 'cantidad', trim_scale(r.cantidad)::text,
                 'escrita', trim_scale(case when p.receta_rinde = 1 then r.cantidad
                                            else coalesce(r.cantidad_capturada, r.cantidad * p.receta_rinde) end)::text,
                 'mermaPb', least(r.merma_bp, ${MERMA_MAXIMA}), 'cuando', ${CUANDO}) as renglon
          from recetas r
          join productos p on p.id = r.producto_id
         where r.organizacion_id = ${organizacionId} and r.activa
           and (${productoIds as string[] | null}::uuid[] is null or r.producto_id = any(${productoIds as string[] | null}::uuid[]))
        union all
        select r.producto_id, r.orden, null, r.id, jsonb_build_object(
                 'id', r.id, 'de', 'preparacion', 'cosaId', r.preparacion_id,
                 'cantidad', trim_scale(r.cantidad)::text, 'escrita', trim_scale(r.cantidad_capturada)::text,
                 'mermaPb', r.merma_bp, 'cuando', ${CUANDO})
          from receta_preparaciones r
         where r.organizacion_id = ${organizacionId}
           and (${productoIds as string[] | null}::uuid[] is null or r.producto_id = any(${productoIds as string[] | null}::uuid[]))
        union all
        select b.producto_id, 0, null, b.insumo_id, jsonb_build_object(
                 'id', b.insumo_id, 'de', 'insumo', 'cosaId', b.insumo_id, 'cantidad', trim_scale(b.cantidad)::text,
                 'escrita', trim_scale(b.cantidad)::text, 'mermaPb', 0, 'cuando', 'siempre')
          from (${porInsumoBase(organizacionId)}) b
         where ${productoIds as string[] | null}::uuid[] is null or b.producto_id = any(${productoIds as string[] | null}::uuid[])
      ) x
     group by x.producto_id
  `.execute(tx);
  return new Map(rows.map((una) => [una.productoId, una.renglones]));
}

/** Las preparaciones activas, con lo que llevan. */
export async function leerPreparaciones(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly PreparacionGuardada[]> {
  const { rows } = await sql<PreparacionGuardada>`
    select p.id, p.nombre, p.unidad_base as unidad, trim_scale(p.rinde)::text as rinde, p.version, p.activa,
           coalesce(jsonb_agg(jsonb_build_object(
             'id', r.id, 'de', case when r.insumo_id is null then 'preparacion' else 'insumo' end,
             'cosaId', coalesce(r.insumo_id, r.lleva_id), 'cantidad', trim_scale(r.cantidad)::text,
             'escrita', trim_scale(r.cantidad)::text, 'mermaPb', r.merma_bp, 'cuando', 'siempre')
             order by r.orden, r.id) filter (where r.id is not null), '[]'::jsonb) as renglones
      from preparaciones p
      left join preparacion_renglones r on r.preparacion_id = p.id
     where p.organizacion_id = ${organizacionId} and p.activa
     group by p.id
     order by public.clave_texto(p.nombre), p.id
  `.execute(tx);
  return rows;
}

export interface PlatilloConReceta {
  readonly id: string;
  readonly nombre: string;
  readonly precioCentavos: bigint;
  readonly categoriaId: string | null;
  readonly rinde: string;
  readonly version: number;
  readonly activo: boolean;
}

/** Un platillo, apartado si se va a escribir su receta. */
export async function leerPlatillo(
  tx: Transaccion,
  organizacionId: string,
  productoId: string,
  { apartar }: { readonly apartar: boolean },
): Promise<PlatilloConReceta | undefined> {
  const { rows } = await sql<PlatilloConReceta>`
    select p.id, p.nombre, ${PRECIO} as "precioCentavos", p.categoria_id as "categoriaId",
           trim_scale(p.receta_rinde)::text as rinde, p.receta_version as version, p.activo
      from productos p
     where p.organizacion_id = ${organizacionId} and p.id = ${productoId}
     ${apartar ? sql`for no key update of p` : sql``}
  `.execute(tx);
  return rows[0];
}

/** Todos los platillos que se venden, para sus nombres y sus precios. */
export async function platillosDe(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly { readonly id: string; readonly nombre: string; readonly precioCentavos: bigint; readonly categoriaId: string | null }[]> {
  return tx
    .selectFrom('productos as p')
    .select(['id', 'nombre', PRECIO.as('precioCentavos'), 'categoria_id as categoriaId'])
    .where('organizacion_id', '=', organizacionId)
    .where('activo', '=', true)
    .orderBy('nombre')
    .orderBy('id')
    .execute();
}

export interface RenglonNuevo {
  readonly de: 'insumo' | 'preparacion';
  readonly cosaId: string;
  readonly unidad: string;
  /** De una porción. */
  readonly cantidad: string;
  readonly escrita: string;
  readonly mermaPb: number;
  readonly cuando: Cuando;
}

/** Cambia la receta completa de un platillo: queda la que se manda. Con el platillo apartado. */
export async function escribirReceta(
  tx: Transaccion,
  organizacionId: string,
  productoId: string,
  { rinde, renglones }: { readonly rinde: string; readonly renglones: readonly RenglonNuevo[] },
): Promise<void> {
  await tx.deleteFrom('recetas').where('organizacion_id', '=', organizacionId).where('producto_id', '=', productoId).execute();
  await tx.deleteFrom('receta_preparaciones').where('organizacion_id', '=', organizacionId).where('producto_id', '=', productoId).execute();
  const conOrden = renglones.map((renglon, orden) => ({ ...renglon, orden }));
  const insumos = conOrden.filter((uno) => uno.de === 'insumo');
  if (insumos.length > 0) {
    await tx
      .insertInto('recetas')
      .values(
        insumos.map((uno) => ({
          organizacion_id: organizacionId,
          producto_id: productoId,
          insumo_id: uno.cosaId,
          cantidad: uno.cantidad,
          unidad: uno.unidad,
          cantidad_capturada: uno.escrita,
          unidad_capturada: uno.unidad,
          merma_bp: uno.mermaPb,
          aplica_canal: CANALES[uno.cuando] as string[] | null,
          orden: uno.orden,
        })),
      )
      .execute();
  }
  const preparaciones = conOrden.filter((uno) => uno.de === 'preparacion');
  if (preparaciones.length > 0) {
    await tx
      .insertInto('receta_preparaciones')
      .values(
        preparaciones.map((uno) => ({
          organizacion_id: organizacionId,
          producto_id: productoId,
          preparacion_id: uno.cosaId,
          cantidad: uno.cantidad,
          cantidad_capturada: uno.escrita,
          merma_bp: uno.mermaPb,
          aplica_canal: CANALES[uno.cuando] as string[] | null,
          orden: uno.orden,
        })),
      )
      .execute();
  }
  await tx
    .updateTable('productos')
    .set((eb) => ({ receta_rinde: rinde, receta_version: eb('receta_version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', productoId)
    .execute();
}

/** Aparta todas las preparaciones del negocio: meter una en otra se decide viéndolas todas. */
export async function apartarPreparaciones(tx: Transaccion, organizacionId: string): Promise<void> {
  await sql`
    select 1 from preparaciones where organizacion_id = ${organizacionId} order by id for update
  `.execute(tx);
}

/** Cambia lo que lleva una preparación: queda lo que se manda. */
export async function escribirPreparacion(
  tx: Transaccion,
  organizacionId: string,
  preparacionId: string,
  { rinde, renglones }: { readonly rinde: string; readonly renglones: readonly RenglonNuevo[] },
): Promise<void> {
  await tx
    .deleteFrom('preparacion_renglones')
    .where('organizacion_id', '=', organizacionId)
    .where('preparacion_id', '=', preparacionId)
    .execute();
  if (renglones.length > 0) {
    await tx
      .insertInto('preparacion_renglones')
      .values(
        renglones.map((uno, orden) => ({
          organizacion_id: organizacionId,
          preparacion_id: preparacionId,
          insumo_id: uno.de === 'insumo' ? uno.cosaId : null,
          lleva_id: uno.de === 'preparacion' ? uno.cosaId : null,
          cantidad: uno.cantidad,
          merma_bp: uno.mermaPb,
          orden,
        })),
      )
      .execute();
  }
  await tx
    .updateTable('preparaciones')
    .set((eb) => ({ rinde, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', preparacionId)
    .execute();
}

export async function crearPreparacion(
  tx: Transaccion,
  organizacionId: string,
  datos: { readonly nombre: string; readonly unidad: string; readonly rinde: string },
): Promise<string> {
  const { id } = await tx
    .insertInto('preparaciones')
    .values({ organizacion_id: organizacionId, nombre: datos.nombre, unidad_base: datos.unidad, rinde: datos.rinde })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export async function cambiarPreparacion(
  tx: Transaccion,
  organizacionId: string,
  preparacionId: string,
  datos: { readonly nombre: string; readonly unidad: string; readonly rinde: string; readonly activa?: boolean },
): Promise<void> {
  await tx
    .updateTable('preparaciones')
    .set((eb) => ({
      nombre: datos.nombre,
      unidad_base: datos.unidad,
      rinde: datos.rinde,
      ...(datos.activa === undefined ? {} : { activa: datos.activa }),
      version: eb('version', '+', 1),
    }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', preparacionId)
    .execute();
}

/** Los que se vendieron desde ese día y no tienen receta, el más vendido primero. */
export async function porEscribir(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  desde: Date,
): Promise<readonly { readonly id: string; readonly nombre: string; readonly vendidos: number }[]> {
  const { rows } = await sql<{ id: string; nombre: string; vendidos: number }>`
    select p.id, p.nombre, v.piezas::float8 as vendidos
      from productos p
      join lateral (
        select sum(l.cantidad) as piezas
          from orden_lineas l
          join ordenes o on o.id = l.orden_id and o.sucursal_id = ${sucursalId} and o.estado <> 'cancelada'
         where l.producto_id = p.id and l.anulada_en is null and l.created_at >= ${desde}
      ) v on v.piezas > 0
     where p.organizacion_id = ${organizacionId} and p.activo
       and ${SIN_RECETA} and p.id not in (select b.producto_id from (${porInsumoBase(organizacionId)}) b)
     order by v.piezas desc, p.nombre, p.id
  `.execute(tx);
  return rows;
}

/** ¿Ya hay otra activa con ese nombre? */
export async function preparacionLlamada(
  tx: Transaccion,
  organizacionId: string,
  nombre: string,
  menosEsta: string | null,
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from preparaciones
     where organizacion_id = ${organizacionId} and activa and id is distinct from ${menosEsta}::uuid
       and public.clave_texto(nombre) = public.clave_texto(${nombre})
  `.execute(tx);
  return rows.length > 0;
}
