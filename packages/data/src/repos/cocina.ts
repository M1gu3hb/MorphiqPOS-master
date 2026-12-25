import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Renglon } from './renglones.ts';

/** Las comandas y sus platillos. Se escriben con su cuenta ya apartada. */

export type EstadoGuardado = 'pendiente' | 'en_preparacion' | 'listo' | 'entregado' | 'cancelado';

export interface PlatilloEnCocina {
  readonly id: string;
  readonly comandaId: string;
  readonly renglonId: string | null;
  readonly estado: EstadoGuardado;
}

/** Los de todas las comandas de la cuenta. */
export async function platillosDeLaCuenta(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<readonly PlatilloEnCocina[]> {
  const filas = await tx
    .selectFrom('comanda_items as i')
    .innerJoin('comandas as c', 'c.id', 'i.comanda_id')
    .select([
      'i.id',
      'i.comanda_id as comandaId',
      'i.orden_linea_id as renglonId',
      'i.estado',
    ])
    .where('c.organizacion_id', '=', organizacionId)
    .where('c.orden_id', '=', cuentaId)
    .orderBy('i.id')
    .execute();
  return filas.map((fila) => ({ ...fila, estado: fila.estado as EstadoGuardado }));
}

/** La siguiente ronda de una cuenta: con ella apartada, dos envíos no toman la misma. */
export async function siguienteRonda(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<number> {
  const { ronda } = await tx
    .selectFrom('comandas')
    .select((eb) => eb.fn.coalesce(eb.fn.max('ronda'), eb.val(0)).as('ronda'))
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .executeTakeFirstOrThrow();
  return Number(ronda) + 1;
}

export interface ComandaNueva {
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly cuentaId: string;
  readonly mesaId: string | null;
  readonly area: 'cocina' | 'barra';
  readonly estacion: { readonly id: string; readonly nombre: string; readonly color: string };
  readonly ronda: number;
  /** Quien la mandó. Nulo: la mandó la mesa y nadie la atiende todavía. */
  readonly empleadoId: string | null;
  readonly origen: 'mesero' | 'portal_qr';
  readonly ahora: Date;
  readonly platillos: readonly PlatilloNuevo[];
}

export interface PlatilloNuevo
  extends Pick<Renglon, 'productoId' | 'nombre' | 'cantidad' | 'nota' | 'tipoVenta' | 'medida' | 'peso' | 'paraLlevar'> {
  readonly renglonId: string;
}

export async function crearComanda(tx: Transaccion, nueva: ComandaNueva): Promise<string> {
  const { id } = await tx
    .insertInto('comandas')
    .values({
      organizacion_id: nueva.organizacionId,
      sucursal_id: nueva.sucursalId,
      orden_id: nueva.cuentaId,
      mesa_id: nueva.mesaId,
      area: nueva.area,
      estacion_preparacion_id: nueva.estacion.id,
      estacion_nombre: nueva.estacion.nombre,
      estacion_color: nueva.estacion.color,
      ronda: nueva.ronda,
      empleado_responsable_id: nueva.empleadoId,
      origen: nueva.origen,
      created_at: nueva.ahora,
      updated_at: nueva.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  await tx
    .insertInto('comanda_items')
    .values(
      nueva.platillos.map((platillo, i) => ({
        organizacion_id: nueva.organizacionId,
        comanda_id: id,
        orden_linea_id: platillo.renglonId,
        producto_id: platillo.productoId,
        producto_nombre: platillo.nombre,
        cantidad: platillo.cantidad,
        notas: platillo.nota,
        tipo_venta: platillo.tipoVenta,
        nombre_porcion: platillo.medida?.nombre ?? null,
        cantidad_variable: platillo.peso === null ? null : String(platillo.peso.cuanto),
        unidad_variable: platillo.peso?.unidad ?? null,
        para_llevar: platillo.paraLlevar,
        orden_visual: i,
        created_at: nueva.ahora,
        updated_at: nueva.ahora,
      })),
    )
    .execute();
  return id;
}

/**
 * Pone unos platillos en un estado, con su hora. Al regresar uno, deja de estar listo. El que sale sin que nadie dijera
 * que lo empezaba no tiene hora de inicio: no se inventa.
 *
 * `hechoEn`: cuándo fue de verdad, si se avisó después. Nunca antes de que llegara.
 */
export async function escribirPlatillos(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
  estado: EstadoGuardado,
  ahora: Date,
  hechoEn: Date = ahora,
): Promise<void> {
  if (ids.length === 0) return;
  const terminado = estado === 'listo' || estado === 'entregado';
  await tx
    .updateTable('comanda_items')
    .set({
      estado,
      updated_at: ahora,
      ...(terminado
        ? { listo_en: sql<Date>`coalesce(listo_en, greatest(created_at, iniciado_en, ${hechoEn}))` }
        : estado === 'en_preparacion'
          ? { iniciado_en: sql<Date>`coalesce(iniciado_en, greatest(created_at, ${hechoEn}))`, listo_en: null }
          : {}),
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .execute();
}

/** Lo cancelado de un renglón regresa a donde iba: sus horas dicen si estaba listo, en el fuego o sin empezar. */
export async function regresarCancelados(
  tx: Transaccion,
  organizacionId: string,
  renglonId: string,
  ahora: Date,
): Promise<void> {
  await sql`
    update comanda_items
       set estado = case when listo_en is not null then 'listo'
                         when iniciado_en is not null then 'en_preparacion'
                         else 'pendiente' end,
           cancelacion_vista_en = null, cancelacion_vista_por = null, updated_at = ${ahora}
     where organizacion_id = ${organizacionId} and orden_linea_id = ${renglonId} and estado = 'cancelado'
  `.execute(tx);
}

/** Cómo va una comanda según sus platillos; sus horas salen de ellos. */
export async function escribirComanda(
  tx: Transaccion,
  organizacionId: string,
  comandaId: string,
  estado: EstadoGuardado,
  ahora: Date,
): Promise<void> {
  await sql`
    update comandas c
       set estado = ${estado === 'pendiente' ? 'nuevo' : estado},
           iniciada_en = t.iniciada,
           lista_en = case when ${estado} in ('listo', 'entregado') then t.lista end,
           entregada_en = case when ${estado} = 'entregado'
                               then coalesce(c.entregada_en, greatest(t.lista, ${ahora}::timestamptz)) end,
           updated_at = ${ahora}
      from (select min(iniciado_en) as iniciada, max(listo_en) as lista
              from comanda_items where comanda_id = ${comandaId} and estado <> 'cancelado') t
     where c.id = ${comandaId} and c.organizacion_id = ${organizacionId}
       and (c.estado <> ${estado === 'pendiente' ? 'nuevo' : estado}
            or c.iniciada_en is distinct from t.iniciada)
  `.execute(tx);
}

/** Cómo va cada renglón en la cocina. */
export async function escribirRenglones(
  tx: Transaccion,
  organizacionId: string,
  renglones: readonly { readonly id: string; readonly estado: EstadoGuardado }[],
  ahora: Date,
): Promise<void> {
  if (renglones.length === 0) return;
  await sql`
    update orden_lineas l set estado_preparacion = n.estado, updated_at = ${ahora}
      from unnest(${renglones.map((r) => r.id)}::uuid[],
                  ${renglones.map((r) => r.estado)}::text[]) as n(id, estado)
     where l.id = n.id and l.organizacion_id = ${organizacionId} and l.estado_preparacion <> n.estado
  `.execute(tx);
}

/** Las comandas siguen a su cuenta cuando cambia de mesa. */
export async function cambiarDeMesa(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  mesaId: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('comandas')
    .set({ mesa_id: mesaId, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .execute();
}

/** Lo que falta por servir le toca ahora a otra persona. */
export async function cambiarDeResponsable(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  empleadoId: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('comandas')
    .set({ empleado_responsable_id: empleadoId, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .where('estado', 'in', ['nuevo', 'en_preparacion', 'listo'])
    .execute();
}

/** «Enterado»: la cocina ya sabe que se cancelaron. El que ya se había visto se queda con quien lo vio primero. */
export async function marcarCancelacionVista(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
  /** Nulo: el teléfono de una estación, que no es de nadie. */
  empleadoId: string | null,
  ahora: Date,
): Promise<readonly string[]> {
  const filas = await tx
    .updateTable('comanda_items')
    .set({ cancelacion_vista_en: ahora, cancelacion_vista_por: empleadoId })
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .where('estado', '=', 'cancelado')
    .where('cancelacion_vista_en', 'is', null)
    .returning('id')
    .execute();
  return filas.map(({ id }) => id);
}

export interface PlatilloDeEstacion extends PlatilloEnCocina {
  readonly cuentaId: string;
}

/** De unos platillos, los que prepara una estación de una sucursal. Lo que no dice de qué estación es, es de la general. */
export async function losDeLaEstacion(
  tx: Transaccion,
  donde: { readonly organizacionId: string; readonly sucursalId: string; readonly estacion: { readonly id: string; readonly general: boolean } },
  ids: readonly string[],
): Promise<readonly PlatilloDeEstacion[]> {
  const { id: estacionId, general } = donde.estacion;
  const filas = await tx
    .selectFrom('comanda_items as i')
    .innerJoin('comandas as c', 'c.id', 'i.comanda_id')
    .select([
      'i.id',
      'i.comanda_id as comandaId',
      'i.orden_linea_id as renglonId',
      'i.estado',
      'c.orden_id as cuentaId',
    ])
    .where('c.organizacion_id', '=', donde.organizacionId)
    .where('c.sucursal_id', '=', donde.sucursalId)
    .where('i.id', 'in', [...ids])
    .where((eb) =>
      eb.or([
        eb('c.estacion_preparacion_id', '=', estacionId),
        ...(general ? [eb('c.estacion_preparacion_id', 'is', null)] : []),
      ]),
    )
    .orderBy('i.id')
    .execute();
  return filas.map((fila) => ({ ...fila, estado: fila.estado as EstadoGuardado }));
}
