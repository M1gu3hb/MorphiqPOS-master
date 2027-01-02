import type { OpcionesElegidas } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Los renglones de una cuenta. Se escriben con ella apartada. */

/** Con qué medida va, cuánto pesó y si se empaca. */
export interface ComoVa {
  readonly medida: { readonly id: string | null; readonly nombre: string } | null;
  readonly peso: {
    readonly cuanto: number;
    readonly unidad: 'g' | 'ml';
    /** A como estaba el kilo o el litro. */
    readonly precioCentavos: bigint;
  } | null;
  readonly paraLlevar: boolean;
}

export interface Renglon {
  readonly id: string;
  readonly productoId: string | null;
  readonly nombre: string;
  /** Texto con cuatro decimales. */
  readonly cantidad: string;
  readonly tipoVenta: string;
  readonly precioCentavos: bigint;
  readonly costoCentavos: bigint;
  readonly subtotalCentavos: bigint;
  readonly descuentoCentavos: bigint;
  readonly totalCentavos: bigint;
  readonly nota: string | null;
  readonly opciones: readonly OpcionesElegidas[] | null;
  readonly medida: ComoVa['medida'];
  readonly peso: Omit<NonNullable<ComoVa['peso']>, 'precioCentavos'> | null;
  /** A como estaba el kilo o el litro. Nulo: por pieza. */
  readonly precioPorUnidadCentavos: bigint | null;
  readonly paraLlevar: boolean;
  readonly area: string | null;
  readonly estadoPreparacion: string;
  readonly marcha: string;
  /** Su lugar en la cuenta. */
  readonly orden: number;
  readonly cortesia: { readonly motivo: string; readonly autorizoId: string } | null;
  readonly anulada: boolean;
  readonly anuladaEn: Date | null;
  /** Si ya se mandó. Lo que no pasa por cocina no tiene comanda: al mandarlo queda servido. */
  readonly enviado: boolean;
  /** De qué renglón del portal salió, o nulo si lo tomó el mesero. */
  readonly portalId: string | null;
  /** Un premio que dio el motor viejo: vale lo que vale, no lo de la carta. */
  readonly esPremio: boolean;
}

/** La medida de un renglón, de la cuenta o de la comanda. */
export const medidaDe = (tabla: 'l' | 'r' | 'i', medidaId: string) =>
  sql.raw(`case when ${tabla}.nombre_porcion is not null then
    json_build_object('id', ${medidaId}, 'nombre', ${tabla}.nombre_porcion) end`);
/**
 * La nota de un renglón, con su cuenta en `o`. Lo que pidió un teléfono lleva también la alergia de esa persona, que es de su
 * salud y dura lo que su visita: con la cuenta cerrada queda sólo lo que escribió en su platillo, hasta que eso se olvide.
 */
export const notaDe = (tabla: 'l' | 'r') =>
  sql.raw(`case when ${tabla}.portal_renglon_id is null or o.estado not in ('pagada', 'cancelada', 'reembolsada') then ${tabla}.notas
    else (select t.nota from portal_renglones t where t.id = ${tabla}.portal_renglon_id) end`);
/** Lo que pesó. Lo que vendió el motor viejo puede venir en kilos o litros. */
export const pesoDe = (tabla: 'l' | 'r' | 'i') =>
  sql.raw(`case when ${tabla}.cantidad_variable is not null and ${tabla}.unidad_variable in ('g', 'ml', 'kg', 'l') then
    json_build_object(
      'cuanto', round(${tabla}.cantidad_variable * case when ${tabla}.unidad_variable in ('kg', 'l') then 1000 else 1 end),
      'unidad', case when ${tabla}.unidad_variable in ('g', 'kg') then 'g' else 'ml' end) end`);

/**
 * El motor viejo guardaba lo de por peso como cantidad (0.35 kg, o 350 g) y al precio de un kilo o de un gramo. Aquí es una
 * pesada: una pieza que vale y cuesta lo que pesó. Se lee así, y así queda si se cambia.
 */
const PESADA_VIEJA = sql.raw(`(l.cantidad_variable is not null and l.cantidad = l.cantidad_variable and l.cantidad <> 1)`);

/** Los renglones de una cuenta en el orden en que se pidieron, también los cancelados. */
export async function leerRenglones(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<readonly Renglon[]> {
  const { rows } = await sql<Renglon>`
    select l.id, l.producto_id as "productoId", l.producto_nombre as nombre,
           (case when ${PESADA_VIEJA} then 1 else l.cantidad end)::text as cantidad, l.tipo_venta as "tipoVenta",
           case when ${PESADA_VIEJA} then l.subtotal_centavos else l.precio_unitario_centavos end as "precioCentavos",
           case when ${PESADA_VIEJA} then round(l.costo_unitario_centavos * l.cantidad)::bigint
                else l.costo_unitario_centavos end as "costoCentavos", l.subtotal_centavos as "subtotalCentavos",
           l.descuento_centavos as "descuentoCentavos", l.total_centavos as "totalCentavos",
           l.notas as nota, l.opciones, ${medidaDe('l', 'l.medida_id')} as medida, ${pesoDe('l')} as peso,
           l.precio_por_unidad_centavos * case when ${PESADA_VIEJA} and l.unidad_variable in ('g', 'ml') then 1000 else 1 end
             as "precioPorUnidadCentavos", l.para_llevar as "paraLlevar", l.area_preparacion_snapshot as area,
           l.estado_preparacion as "estadoPreparacion", l.marcha_estado as marcha,
           l.orden_visual as orden, l.anulada_en is not null as anulada,
           l.anulada_en as "anuladaEn", l.portal_renglon_id as "portalId",
           l.tipo_linea = 'canje_lealtad' as "esPremio",
           case when l.cortesia_motivo is null then null
                else json_build_object('motivo', l.cortesia_motivo,
                                       'autorizoId', l.cortesia_autoriza_id) end as cortesia,
           (l.estado_preparacion <> 'pendiente' or exists (
             select 1 from comanda_items i
              where i.orden_linea_id = l.id and i.organizacion_id = l.organizacion_id)) as enviado
      from orden_lineas l
     where l.organizacion_id = ${organizacionId} and l.orden_id = ${cuentaId}
     order by l.orden_visual, l.created_at, l.anulada_en nulls first, l.id
  `.execute(tx);
  return rows;
}

export interface ImportesDeRenglon {
  readonly id: string;
  readonly descuentoCentavos: bigint;
  readonly totalCentavos: bigint;
  readonly utilidadCentavos: bigint;
}

/** Guarda lo que le tocó a cada renglón. Sólo escribe los que cambian. */
export async function escribirImportes(
  tx: Transaccion,
  organizacionId: string,
  renglones: readonly ImportesDeRenglon[],
  ahora: Date,
): Promise<void> {
  if (renglones.length === 0) return;
  await sql`
    update orden_lineas l
       set descuento_centavos = n.descuento, total_centavos = n.total,
           utilidad_centavos = n.utilidad, updated_at = ${ahora}
      from unnest(${renglones.map((r) => r.id)}::uuid[],
                  ${renglones.map((r) => r.descuentoCentavos)}::bigint[],
                  ${renglones.map((r) => r.totalCentavos)}::bigint[],
                  ${renglones.map((r) => r.utilidadCentavos)}::bigint[])
             as n(id, descuento, total, utilidad)
     where l.id = n.id and l.organizacion_id = ${organizacionId}
       and (l.descuento_centavos, l.total_centavos, l.utilidad_centavos)
           is distinct from (n.descuento, n.total, n.utilidad)
  `.execute(tx);
}

export interface ContenidoDelRenglon extends ComoVa {
  readonly productoId: string | null;
  readonly nombre: string;
  readonly cantidad: number;
  readonly precioCentavos: bigint;
  readonly costoCentavos: bigint;
  readonly subtotalCentavos: bigint;
  readonly area: string;
  readonly nota: string | null;
  readonly vaDespues: boolean;
  readonly elegidas: readonly OpcionesElegidas[];
}

/** El tiempo que lleva lo que «va después»: la base lo pide para retenerlo. */
const DESPUES = 2;

function columnasDelRenglon(renglon: ContenidoDelRenglon) {
  return {
    producto_id: renglon.productoId,
    producto_nombre: renglon.nombre,
    cantidad: String(renglon.cantidad),
    unidad: 'pieza',
    precio_unitario_centavos: renglon.precioCentavos,
    costo_unitario_centavos: renglon.costoCentavos,
    subtotal_centavos: renglon.subtotalCentavos,
    // Mientras no se recalcule la cuenta, sin descuento.
    descuento_centavos: 0n,
    total_centavos: renglon.subtotalCentavos,
    area_preparacion_snapshot: renglon.area,
    notas: renglon.nota,
    marcha_estado: renglon.vaDespues ? 'retenida' : 'inmediata',
    tiempo_servicio: renglon.vaDespues ? DESPUES : null,
    opciones: renglon.elegidas.length === 0 ? null : JSON.stringify(renglon.elegidas),
    medida_id: renglon.medida?.id ?? null,
    nombre_porcion: renglon.medida?.nombre ?? null,
    tipo_venta: renglon.peso === null ? 'precio_fijo' : 'variable_medida',
    cantidad_variable: renglon.peso === null ? null : String(renglon.peso.cuanto),
    unidad_variable: renglon.peso?.unidad ?? null,
    precio_por_unidad_centavos: renglon.peso?.precioCentavos ?? null,
    para_llevar: renglon.paraLlevar,
  };
}

/** Lo elegido, también en filas: así lo cuentan los reportes y el inventario. */
async function escribirElegidas(
  tx: Transaccion,
  renglonId: string,
  elegidas: readonly OpcionesElegidas[],
): Promise<void> {
  const filas = elegidas.flatMap(({ grupoId, grupo, opciones }) =>
    opciones.map((opcion) => ({
      orden_linea_id: renglonId,
      modificador_id: grupoId,
      modificador_nombre: grupo,
      opcion_id: opcion.id,
      opcion_nombre: opcion.nombre,
      precio_extra_centavos: BigInt(Math.max(0, opcion.precioCentavos)),
      delta_precio_centavos: BigInt(opcion.precioCentavos),
    })),
  );
  if (filas.length > 0) await tx.insertInto('orden_linea_modificadores').values(filas).execute();
}

export async function agregarRenglon(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  orden: number,
  renglon: ContenidoDelRenglon,
  ahora: Date,
  portalId: string | null = null,
): Promise<string> {
  const { id } = await tx
    .insertInto('orden_lineas')
    .values({
      ...columnasDelRenglon(renglon),
      organizacion_id: organizacionId,
      orden_id: cuentaId,
      orden_visual: orden,
      portal_renglon_id: portalId,
      created_at: ahora,
      updated_at: ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  await escribirElegidas(tx, id, renglon.elegidas);
  return id;
}

/** Cambia un renglón que no se ha mandado. */
export async function cambiarRenglon(
  tx: Transaccion,
  organizacionId: string,
  renglonId: string,
  renglon: ContenidoDelRenglon,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('orden_lineas')
    .set({ ...columnasDelRenglon(renglon), updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', renglonId)
    .execute();
  await tx.deleteFrom('orden_linea_modificadores').where('orden_linea_id', '=', renglonId).execute();
  await escribirElegidas(tx, renglonId, renglon.elegidas);
}

/** Borra renglones que no se han mandado: como si no se hubieran pedido. */
export async function quitarRenglones(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  await tx.deleteFrom('orden_linea_modificadores').where('orden_linea_id', 'in', [...ids]).execute();
  await tx
    .deleteFrom('orden_lineas')
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .execute();
}

/** Lo que se manda: deja de esperar, y lo que no pasa por cocina queda servido. */
export async function marcarEnviados(
  tx: Transaccion,
  organizacionId: string,
  renglones: { readonly aCocina: readonly string[]; readonly servidos: readonly string[] },
  ahora: Date,
): Promise<void> {
  const todos = [...renglones.aCocina, ...renglones.servidos];
  await tx
    .updateTable('orden_lineas')
    .set({ marcha_estado: 'marchada', updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', todos)
    .where('marcha_estado', '=', 'retenida')
    .execute();
  if (renglones.servidos.length === 0) return;
  await tx
    .updateTable('orden_lineas')
    .set({ estado_preparacion: 'entregado', updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...renglones.servidos])
    .execute();
}

/** Cambia lo que dice cada renglón para la cocina. */
export async function escribirNotas(
  tx: Transaccion,
  organizacionId: string,
  notas: readonly { readonly id: string; readonly nota: string | null }[],
): Promise<void> {
  if (notas.length === 0) return;
  await sql`
    update orden_lineas l set notas = n.nota
      from unnest(${notas.map((una) => una.id)}::uuid[], ${notas.map((una) => una.nota)}::text[]) as n(id, nota)
     where l.id = n.id and l.organizacion_id = ${organizacionId}
  `.execute(tx);
}

/** Lo vuelve cortesía, o deja de serlo. En cortesía no suma: la base no acepta otra cosa. */
export async function escribirCortesia(
  tx: Transaccion,
  organizacionId: string,
  renglonId: string,
  cortesia: Renglon['cortesia'],
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('orden_lineas')
    .set({
      cortesia_motivo: cortesia?.motivo ?? null,
      cortesia_autoriza_id: cortesia?.autorizoId ?? null,
      cortesia_en: cortesia === null ? null : ahora,
      ...(cortesia === null
        ? {}
        : { descuento_centavos: sql<bigint>`subtotal_centavos`, total_centavos: 0n }),
      updated_at: ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', renglonId)
    .execute();
}

/** Deja de cobrar un renglón. No lo borra: se queda con su motivo y quién respondió por él. */
export async function anularRenglon(
  tx: Transaccion,
  organizacionId: string,
  renglonId: string,
  datos: { readonly motivo: string; readonly autorizaId: string; readonly ahora: Date },
): Promise<void> {
  await tx
    .updateTable('orden_lineas')
    .set({
      anulada_en: datos.ahora,
      motivo_anulacion: datos.motivo,
      empleado_anula_id: datos.autorizaId,
      updated_at: datos.ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', renglonId)
    .execute();
}

/** Lo cancelado se vuelve a cobrar. */
export async function regresarRenglon(
  tx: Transaccion,
  organizacionId: string,
  renglonId: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('orden_lineas')
    .set({ anulada_en: null, motivo_anulacion: null, empleado_anula_id: null, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', renglonId)
    .execute();
}

interface Porcion {
  readonly cantidad: string;
  readonly subtotalCentavos: bigint;
  readonly descuentoCentavos: bigint;
  readonly totalCentavos: bigint;
}

/**
 * Saca unas piezas a un renglón propio, con sus platillos de cocina y sus horas. Devuelve el nuevo.
 */
export async function apartarPiezas(
  tx: Transaccion,
  organizacionId: string,
  renglonId: string,
  seVan: Porcion,
  quedan: Porcion,
  ahora: Date,
): Promise<string> {
  const { rows } = await sql<{ id: string }>`
    insert into orden_lineas (
      orden_id, organizacion_id, producto_id, producto_nombre, sku, codigo_barras, cantidad, unidad,
      precio_unitario_centavos, costo_unitario_centavos, descuento_centavos, subtotal_centavos,
      total_centavos, tipo_venta, notas, orden_visual, created_at, updated_at, estado_preparacion,
      area_preparacion_snapshot, marcha_estado, tiempo_servicio, opciones, mesa_origen_numero,
      portal_renglon_id, medida_id, nombre_porcion, para_llevar, gasto)
    select orden_id, organizacion_id, producto_id, producto_nombre, sku, codigo_barras,
           ${seVan.cantidad}::numeric, unidad, precio_unitario_centavos, costo_unitario_centavos,
           ${seVan.descuentoCentavos}, ${seVan.subtotalCentavos}, ${seVan.totalCentavos}, tipo_venta,
           notas, orden_visual, created_at, ${ahora}, estado_preparacion, area_preparacion_snapshot,
           marcha_estado, tiempo_servicio, opciones, mesa_origen_numero, portal_renglon_id, medida_id, nombre_porcion,
           para_llevar, gasto
      from orden_lineas where id = ${renglonId} and organizacion_id = ${organizacionId}
    returning id
  `.execute(tx);
  const nuevo = rows[0]?.id;
  if (nuevo === undefined) throw new Error('El renglón que se iba a partir ya no está.');
  await sql`
    insert into orden_linea_modificadores (
      orden_linea_id, modificador_id, modificador_nombre, opcion_id, opcion_nombre,
      precio_extra_centavos, delta_precio_centavos)
    select ${nuevo}, modificador_id, modificador_nombre, opcion_id, opcion_nombre,
           precio_extra_centavos, delta_precio_centavos
      from orden_linea_modificadores where orden_linea_id = ${renglonId}
  `.execute(tx);
  await sql`
    insert into comanda_items (
      organizacion_id, comanda_id, orden_linea_id, producto_id, producto_nombre, cantidad, notas,
      estado, tipo_venta, nombre_porcion, para_llevar, orden_visual, created_at, updated_at, iniciado_en, listo_en)
    select organizacion_id, comanda_id, ${nuevo}, producto_id, producto_nombre,
           ${seVan.cantidad}::numeric, notas, estado, tipo_venta, nombre_porcion, para_llevar, orden_visual, created_at,
           ${ahora},
           iniciado_en, listo_en
      from comanda_items where orden_linea_id = ${renglonId} and organizacion_id = ${organizacionId}
  `.execute(tx);
  await tx
    .updateTable('comanda_items')
    .set({ cantidad: quedan.cantidad, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_linea_id', '=', renglonId)
    .execute();
  await tx
    .updateTable('orden_lineas')
    .set({
      cantidad: quedan.cantidad,
      subtotal_centavos: quedan.subtotalCentavos,
      descuento_centavos: quedan.descuentoCentavos,
      total_centavos: quedan.totalCentavos,
      updated_at: ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', renglonId)
    .execute();
  return nuevo;
}
