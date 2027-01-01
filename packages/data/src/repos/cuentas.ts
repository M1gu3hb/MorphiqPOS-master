import { sql, type Updateable } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Esquema } from '../esquema.ts';
import { comoSeQuito, type DescuentoQuitado } from './descuento-quitado.ts';

/** La cuenta de una mesa (`ordenes`) y sus partes, para cambiarla. Sus renglones, en `renglones.ts`. */

export interface DescuentoDeCuenta {
  /** `porcentaje`: `valor` en puntos base. `monto`: en centavos. */
  readonly tipo: 'porcentaje' | 'monto';
  readonly valor: bigint;
  readonly motivo: string;
  readonly pideId: string;
  readonly autorizaId: string;
  /** Hasta cuánto podía dar quien lo autorizó, ese día. Nulo si no se anotó: vale el de hoy. */
  readonly tope: TopeDeDescuento | null;
}

export interface TopeDeDescuento {
  /** En puntos base: 1000 es 10 %. */
  readonly topeBp: number;
  /** Además, en dinero. Nulo si no lo tiene. */
  readonly topeCentavos: bigint | null;
}

/** El que ya tenía una cuenta: sobre cuánto se calculó y de cuánto fue. */
export interface DescuentoPuesto extends DescuentoDeCuenta {
  readonly baseCentavos: bigint;
  readonly montoCentavos: bigint;
}

export interface IvaDeCuenta {
  /** En puntos base: 1600 es 16 %. */
  readonly tasaPuntosBase: number;
  readonly incluidoEnPrecio: boolean;
}

export interface CuentaApartada {
  readonly id: string;
  readonly sucursalId: string;
  readonly mesaId: string | null;
  readonly paraLlevar: boolean;
  readonly estado: string;
  readonly personas: number;
  readonly serie: string;
  readonly folio: bigint | null;
  readonly atiendeId: string | null;
  readonly subtotalCentavos: bigint;
  readonly descuentoCentavos: bigint;
  readonly totalCentavos: bigint;
  readonly descuento: DescuentoPuesto | null;
  /** El que se le quitó solo, si no se ha puesto otro. */
  readonly descuentoQuitado: DescuentoQuitado | null;
  /** Con el que se abrió. Nulo si no lo trae: vale el del negocio. */
  readonly iva: IvaDeCuenta | null;
}

/** Con la cuenta ya apartada: antes, otro podría estar cambiando sus renglones. */
async function deCuantoFue(tx: Transaccion, organizacionId: string, cuentas: readonly string[]) {
  if (cuentas.length === 0) return new Map<string, never>();
  const { rows } = await sql<{ id: string; baseCentavos: bigint; montoCentavos: bigint }>`
    select orden_id as id, sum(subtotal_centavos)::bigint as "baseCentavos",
           sum(descuento_centavos)::bigint as "montoCentavos"
      from orden_lineas
     where organizacion_id = ${organizacionId} and orden_id = any(${cuentas}::uuid[])
       and cortesia_motivo is null and anulada_en is null
     group by orden_id
  `.execute(tx);
  return new Map(rows.map(({ id, ...cuanto }) => [id, cuanto]));
}

/** Aparta las cuentas, siempre por id. Es el primer candado: todo lo de una cuenta espera aquí. */
export async function apartarCuentas(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
): Promise<readonly CuentaApartada[]> {
  if (ids.length === 0) return [];
  const filas = await tx
    .selectFrom('ordenes')
    .selectAll()
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .orderBy('id')
    .forUpdate()
    .execute();
  const conDescuento = filas.filter((o) => o.descuento_tipo !== null).map((o) => o.id);
  const cuanto = await deCuantoFue(tx, organizacionId, conDescuento);
  return filas.map((o) => ({
    id: o.id,
    sucursalId: o.sucursal_id,
    mesaId: o.mesa_id,
    paraLlevar: o.canal === 'llevar' && o.mesa_id === null,
    estado: o.estado,
    personas: o.personas,
    serie: o.serie,
    folio: o.folio,
    atiendeId: o.empleado_atiende_id,
    subtotalCentavos: o.subtotal_centavos,
    descuentoCentavos: o.descuento_centavos,
    totalCentavos: o.total_centavos,
    iva:
      o.iva_bp === null || o.iva_incluido === null
        ? null
        : { tasaPuntosBase: o.iva_bp, incluidoEnPrecio: o.iva_incluido },
    descuento:
      o.descuento_tipo === null
        ? null
        : {
            tipo: o.descuento_tipo as DescuentoDeCuenta['tipo'],
            valor: o.descuento_valor ?? 0n,
            motivo: o.descuento_motivo ?? '',
            pideId: o.descuento_pide_id ?? '',
            autorizaId: o.descuento_autoriza_id ?? '',
            tope:
              o.descuento_tope_bp === null
                ? null
                : { topeBp: o.descuento_tope_bp, topeCentavos: o.descuento_tope_centavos },
            ...(cuanto.get(o.id) ?? { baseCentavos: 0n, montoCentavos: 0n }),
          },
    descuentoQuitado: comoSeQuito(o.descuento_quitado),
  }));
}

export async function crearCuenta(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly terminalId: string | null;
    readonly mesaId: string;
    readonly personas: number;
    /** Nulo si la abrió la mesa desde su teléfono y nadie la tiene de fijo. */
    readonly atiendeId: string | null;
    readonly nombre: string | null;
    readonly unionId: string | null;
    readonly iva: IvaDeCuenta;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('ordenes')
    .values({
      organizacion_id: datos.organizacionId,
      sucursal_id: datos.sucursalId,
      terminal_id: datos.terminalId,
      mesa_id: datos.mesaId,
      personas: datos.personas,
      empleado_atiende_id: datos.atiendeId,
      cliente_nombre: datos.nombre,
      union_id: datos.unionId,
      iva_bp: datos.iva.tasaPuntosBase,
      iva_incluido: datos.iva.incluidoEnPrecio,
      estrategia_captura: 'mesa',
      estrategia_cumplimiento: 'preparacion',
      created_at: datos.ahora,
      updated_at: datos.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** Cambia una cuenta ya apartada. */
export async function escribirCuenta(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  cambio: Updateable<Esquema['ordenes']>,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('ordenes')
    .set({ ...cambio, version: sql<number>`version + 1`, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', cuentaId)
    .execute();
}

export interface ParteDeCuenta {
  readonly indice: number;
  readonly totalCentavos: bigint;
  readonly pagadaEn: Date | null;
}

export async function leerPartes(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<readonly ParteDeCuenta[]> {
  return tx
    .selectFrom('partes_cuenta')
    .select(['indice', 'total_centavos as totalCentavos', 'pagada_en as pagadaEn'])
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .orderBy('indice')
    .execute();
}

/** Deja la cuenta dividida en esas partes; sin ninguna, entera. */
export async function guardarPartes(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  partes: readonly ParteDeCuenta[],
): Promise<void> {
  await tx
    .deleteFrom('partes_cuenta')
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .execute();
  if (partes.length === 0) return;
  await tx
    .insertInto('partes_cuenta')
    .values(
      partes.map((parte) => ({
        organizacion_id: organizacionId,
        orden_id: cuentaId,
        indice: parte.indice,
        total_centavos: parte.totalCentavos,
        pagada_en: parte.pagadaEn,
      })),
    )
    .execute();
}

/** El siguiente número de una serie. Bloquea esa serie hasta que termina la transacción. */
export async function tomarFolio(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  serie: string,
): Promise<bigint> {
  const { rows } = await sql<{ folio: bigint }>`
    insert into folios as f (organizacion_id, sucursal_id, serie, siguiente)
    values (${organizacionId}, ${sucursalId}, ${serie}, 2)
    on conflict (organizacion_id, sucursal_id, serie) do update set siguiente = f.siguiente + 1
    returning f.siguiente - 1 as folio
  `.execute(tx);
  const folio = rows[0]?.folio;
  if (folio === undefined) throw new Error(`No se pudo tomar folio de la serie ${serie}.`);
  return folio;
}

/** Lo que un negocio configuró y hace falta para cobrar: cómo se llama, su zona y su documento de ajustes. */
export async function leerAjustes(
  tx: Transaccion,
  organizacionId: string,
): Promise<{ readonly nombre: string; readonly zona: string; readonly valores: unknown }> {
  const fila = await tx
    .selectFrom('organizaciones as o')
    .leftJoin('configuracion as c', 'c.organizacion_id', 'o.id')
    .select(['o.nombre', 'o.zona_horaria as zona', 'c.valores'])
    .where('o.id', '=', organizacionId)
    .executeTakeFirstOrThrow();
  return fila;
}

export interface TopeGuardado {
  readonly rol: string;
  readonly topeBp: number;
  readonly topeCentavos: bigint;
}

/** Los topes de descuento que puso el negocio. Un puesto sin fila usa el de fábrica. */
export async function leerTopes(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly TopeGuardado[]> {
  return tx
    .selectFrom('topes_descuento')
    .select(['rol', 'tope_bp as topeBp', 'tope_centavos as topeCentavos'])
    .where('organizacion_id', '=', organizacionId)
    .execute();
}

/** A las que todavía se les cobra algo. */
const SIN_CERRAR = sql.raw(`array['borrador', 'confirmada', 'en_preparacion', 'lista', 'cuenta_solicitada',
  'parcialmente_pagada', 'suspendida']`);

/** Le anota un IVA a cada cuenta sin cerrar que no trae el suyo. */
export async function anotarIva(
  tx: Transaccion,
  organizacionId: string,
  { tasaPuntosBase, incluidoEnPrecio }: IvaDeCuenta,
): Promise<void> {
  await sql`
    with suyas as (
      select id from ordenes
       where organizacion_id = ${organizacionId} and estado = any(${SIN_CERRAR}) and iva_bp is null
       order by id for update
    )
    update ordenes o set iva_bp = ${tasaPuntosBase}, iva_incluido = ${incluidoEnPrecio}
      from suyas where o.id = suyas.id
  `.execute(tx);
}

/** Le anota su tope a cada descuento sin él, según el puesto de quien lo autorizó. */
export async function anotarTopes(
  tx: Transaccion,
  organizacionId: string,
  topes: readonly (TopeDeDescuento & { readonly rol: string })[],
): Promise<void> {
  await sql`
    with suyas as (
      select id from ordenes
       where organizacion_id = ${organizacionId} and estado = any(${SIN_CERRAR})
         and descuento_tipo is not null and descuento_tope_bp is null
       order by id for update
    )
    update ordenes o set descuento_tope_bp = t.bp, descuento_tope_centavos = t.centavos
      from suyas, empleos e,
           unnest(${topes.map((t) => t.rol)}::text[], ${topes.map((t) => t.topeBp)}::int[],
                  ${topes.map((t) => t.topeCentavos)}::bigint[]) as t(rol, bp, centavos)
     where o.id = suyas.id and e.id = o.descuento_autoriza_id and t.rol = e.rol
  `.execute(tx);
}

export async function guardarTopes(
  tx: Transaccion,
  organizacionId: string,
  topes: readonly TopeGuardado[],
): Promise<void> {
  await tx
    .insertInto('topes_descuento')
    .values(
      topes.map(({ rol, topeBp, topeCentavos }) => ({
        organizacion_id: organizacionId,
        rol,
        tope_bp: topeBp,
        tope_centavos: topeCentavos,
      })),
    )
    .onConflict((ya) =>
      ya.columns(['organizacion_id', 'rol']).doUpdateSet((e) => ({
        tope_bp: e.ref('excluded.tope_bp'),
        tope_centavos: e.ref('excluded.tope_centavos'),
        actualizado_en: sql<Date>`now()`,
      })),
    )
    .execute();
}

/** Cierra una cuenta que no consumió nada. */
export async function cancelarCuenta(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  motivo: string,
  empleadoId: string,
  ahora: Date,
): Promise<void> {
  const cierre = sql<Date>`greatest(created_at, ${ahora})`;
  await tx
    .updateTable('ordenes')
    .set({
      estado: 'cancelada',
      motivo_cancelacion: motivo,
      cancelada_por: empleadoId,
      cancelada_en: cierre,
      cerrada_en: cierre,
      version: sql<number>`version + 1`,
      updated_at: ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', cuentaId)
    .execute();
}

/**
 * Pasa todo lo de una cuenta a otra al unir sus mesas. La que se vacía queda `absorbida`: no se borra,
 * porque su apertura y sus relevos ya ocurrieron.
 */
export async function absorberCuenta(
  tx: Transaccion,
  organizacionId: string,
  absorbida: { readonly id: string; readonly mesaNumero: number },
  queda: { readonly id: string; readonly mesaId: string; readonly unionId: string },
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('orden_lineas')
    .set({
      orden_id: queda.id,
      // De qué mesa venía, para poder separar la cuenta por mesa después.
      mesa_origen_numero: sql<number>`coalesce(mesa_origen_numero, ${absorbida.mesaNumero}::int)`,
      updated_at: ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', absorbida.id)
    .execute();
  await tx
    .updateTable('comandas')
    .set({ orden_id: queda.id, mesa_id: queda.mesaId, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', absorbida.id)
    .execute();
  await tx
    .updateTable('relevos_atencion')
    .set({ hasta: sql<Date>`greatest(desde, ${ahora})`, consumo_fin_centavos: sql`consumo_inicio_centavos` })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', absorbida.id)
    .where('hasta', 'is', null)
    .execute();
  await guardarPartes(tx, organizacionId, absorbida.id, []);
  // Si la que queda no traía cliente, es el de ésta: la visita sigue siendo suya.
  await sql`
    update ordenes q set cliente_id = v.cliente_id
      from ordenes v
     where q.organizacion_id = ${organizacionId} and v.organizacion_id = ${organizacionId}
       and q.id = ${queda.id} and v.id = ${absorbida.id} and q.cliente_id is null and v.cliente_id is not null
  `.execute(tx);
  await tx
    .updateTable('ordenes')
    .set({
      estado: 'absorbida',
      cliente_id: null,
      // Ya no se ve en ningún lado, y sin su cliente no habría cómo encontrarla el día que se borre.
      cliente_nombre: null,
      union_id: queda.unionId,
      subtotal_centavos: 0n,
      descuento_centavos: 0n,
      impuestos_centavos: 0n,
      total_centavos: 0n,
      costo_total_centavos: 0n,
      utilidad_centavos: 0n,
      margen_bp: 0,
      descuento_tipo: null,
      descuento_valor: null,
      descuento_motivo: null,
      descuento_pide_id: null,
      descuento_autoriza_id: null,
      descuento_tope_bp: null,
      descuento_tope_centavos: null,
      cerrada_en: sql<Date>`greatest(created_at, ${ahora})`,
      version: sql<number>`version + 1`,
      updated_at: ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', absorbida.id)
    .execute();
}

/** Si se juntó con otra y sus mesas siguen unidas: es la que quedó, o una de las que pasaron a ella. */
export async function sigueJunta(tx: Transaccion, organizacionId: string, cuentaId: string): Promise<boolean> {
  const { rows } = await sql`
    select 1 from ordenes o
      join uniones_mesa u on u.id = o.union_id and u.cerrada_en is null
      join ordenes otra on otra.union_id = u.id and otra.id <> o.id and 'absorbida' in (o.estado, otra.estado)
     where o.organizacion_id = ${organizacionId} and o.id = ${cuentaId} limit 1
  `.execute(tx);
  return rows.length > 0;
}

/** En qué cuenta está hoy lo de ésta: ella misma, o la última que se quedó con todo al juntar mesas. */
export async function dondeQuedo(tx: Transaccion, organizacionId: string, cuentaId: string): Promise<string | null> {
  const { rows } = await sql<{ id: string }>`
    with recursive sigue as (
      select id, estado, union_id from ordenes where organizacion_id = ${organizacionId} and id = ${cuentaId}
      union
      select q.id, q.estado, q.union_id from sigue s
        join uniones_mesa u on u.id = s.union_id
        join ordenes q on q.id = u.orden_id
       where s.estado = 'absorbida'
    )
    select id from sigue where estado <> 'absorbida' limit 1
  `.execute(tx);
  return rows[0]?.id ?? null;
}

/** La pidieron; `llevada`: además se imprimió y se llevó a la mesa. */
export async function pedirCuenta(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  llevada: boolean,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('ordenes')
    .set({
      // La que ya tiene algo pagado sigue a medio pagar.
      estado: sql<string>`case estado when 'parcialmente_pagada' then estado else 'cuenta_solicitada' end`,
      ...(llevada
        ? {
            precuentas_impresas: sql<number>`precuentas_impresas + 1`,
            precuenta_impresa_en: ahora,
          }
        : {}),
      version: sql<number>`version + 1`,
      updated_at: ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', cuentaId)
    .execute();
}
