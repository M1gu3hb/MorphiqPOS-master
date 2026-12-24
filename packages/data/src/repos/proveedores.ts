import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Los proveedores, lo que traen y a cómo. */

export interface ProveedorGuardado {
  readonly id: string;
  readonly nombre: string;
  readonly telefono: string | null;
  readonly contacto: string | null;
  /** 1 lunes … 7 domingo. */
  readonly pasa: readonly number[];
  readonly diasDeCredito: number;
  readonly activo: boolean;
  readonly version: number;
}

const COLUMNAS = sql`
  v.id, v.nombre, v.telefono, v.contacto, v.dia_visita as pasa, v.dias_credito as "diasDeCredito", v.activo, v.version`;

export async function leerProveedores(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly ProveedorGuardado[]> {
  const { rows } = await sql<ProveedorGuardado>`
    select ${COLUMNAS} from proveedores v
     where v.organizacion_id = ${organizacionId} and v.activo
     order by public.clave_texto(v.nombre), v.id
  `.execute(tx);
  return rows;
}

/**
 * Uno, por su id o por su nombre sin contar acentos ni mayúsculas. Apartado: por nombre, aunque todavía no exista, y
 * así dos personas no dan de alta el mismo a la vez.
 */
export async function apartarProveedor(
  tx: Transaccion,
  organizacionId: string,
  cual: { readonly id: string } | { readonly nombre: string },
): Promise<ProveedorGuardado | undefined> {
  if ('nombre' in cual) {
    await sql`
      select pg_advisory_xact_lock(hashtext('morphiqpos.compras.proveedor'),
                                   hashtext(${organizacionId}::text || public.clave_texto(${cual.nombre})))
    `.execute(tx);
  }
  const es = 'id' in cual ? sql`v.id = ${cual.id}` : sql`public.clave_texto(v.nombre) = public.clave_texto(${cual.nombre})`;
  const { rows } = await sql<ProveedorGuardado>`
    select ${COLUMNAS} from proveedores v
     where v.organizacion_id = ${organizacionId} and ${es}
     order by v.activo desc, v.created_at limit 1
       for no key update of v
  `.execute(tx);
  return rows[0];
}

export interface DatosDelProveedor {
  readonly nombre: string;
  readonly telefono: string | null;
  readonly contacto: string | null;
  readonly pasa: readonly number[];
  readonly diasDeCredito: number;
}

const enColumnas = (datos: DatosDelProveedor) => ({
  nombre: datos.nombre,
  telefono: datos.telefono,
  contacto: datos.contacto,
  dia_visita: [...datos.pasa],
  dias_credito: datos.diasDeCredito,
});

export async function crearProveedor(
  tx: Transaccion,
  organizacionId: string,
  datos: DatosDelProveedor,
): Promise<string> {
  const { id } = await tx
    .insertInto('proveedores')
    .values({ organizacion_id: organizacionId, ...enColumnas(datos) })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** Cambia sus datos, o lo regresa si estaba archivado. */
export async function cambiarProveedor(
  tx: Transaccion,
  organizacionId: string,
  proveedorId: string,
  datos: DatosDelProveedor,
): Promise<void> {
  await tx
    .updateTable('proveedores')
    .set((eb) => ({ ...enColumnas(datos), activo: true, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', proveedorId)
    .execute();
}

export async function activarProveedor(
  tx: Transaccion,
  organizacionId: string,
  proveedorId: string,
  activo: boolean,
): Promise<void> {
  await tx
    .updateTable('proveedores')
    .set((eb) => ({ activo, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', proveedorId)
    .execute();
}

export interface RenglonComprado {
  readonly compraId: string;
  readonly insumoId: string;
  readonly nombre: string;
  readonly fecha: string;
  readonly presentacionId: string | null;
  readonly cuantas: string;
  readonly trae: string;
  /** En la unidad del insumo. */
  readonly cantidad: string;
  readonly total: bigint;
}

/** Lo que ha traído, de lo más nuevo a lo más viejo, de sus últimas notas que siguen en pie. */
export async function loQueHaTraido(
  tx: Transaccion,
  organizacionId: string,
  proveedorId: string,
  notas: number,
): Promise<readonly RenglonComprado[]> {
  const { rows } = await sql<RenglonComprado>`
    with ultimas as (
      select c.id, c.fecha, c.created_at from compras c
       where c.organizacion_id = ${organizacionId} and c.proveedor_id = ${proveedorId}
         and not exists (select 1 from operaciones d where d.deshace_id = c.operacion_id)
       order by c.fecha desc, c.created_at desc limit ${notas})
    select u.id as "compraId", l.insumo_id as "insumoId", i.nombre, to_char(u.fecha, 'YYYY-MM-DD') as fecha,
           l.presentacion_id as "presentacionId", trim_scale(l.cantidad_capturada)::text as cuantas, trim_scale(l.equivalencia)::text as trae,
           l.cantidad::text as cantidad, l.costo_total_centavos as total
      from ultimas u
      join compra_lineas l on l.compra_id = u.id
      join insumos i on i.id = l.insumo_id and i.activo
     order by u.fecha desc, u.created_at desc, l.created_at, l.id
  `.execute(tx);
  return rows;
}

/** La última vez que se compró cada insumo, con quien haya sido: cuánto llegó y cuánto se pagó. */
export async function ultimaVez(
  tx: Transaccion,
  organizacionId: string,
  insumoIds: readonly string[],
): Promise<ReadonlyMap<string, { readonly cantidad: string; readonly total: bigint }>> {
  const { rows } = await sql<{ insumoId: string; cantidad: string; total: bigint }>`
    select distinct on (l.insumo_id) l.insumo_id as "insumoId", l.cantidad::text as cantidad,
           l.costo_total_centavos as total
      from compra_lineas l join compras c on c.id = l.compra_id
     where l.organizacion_id = ${organizacionId} and l.insumo_id = any(${[...insumoIds]}::uuid[])
       and l.costo_total_centavos > 0
       and not exists (select 1 from operaciones d where d.deshace_id = c.operacion_id)
     order by l.insumo_id, c.fecha desc, c.created_at desc, l.id
  `.execute(tx);
  return new Map(rows.map((una) => [una.insumoId, una]));
}

/** Lo que se le ha comprado desde un día. */
export async function compradoDesde(
  tx: Transaccion,
  organizacionId: string,
  proveedorId: string,
  desde: string,
): Promise<bigint> {
  const { rows } = await sql<{ total: bigint }>`
    select coalesce(sum(c.total_centavos), 0)::bigint as total from compras c
     where c.organizacion_id = ${organizacionId} and c.proveedor_id = ${proveedorId} and c.fecha >= ${desde}::date
       and not exists (select 1 from operaciones d where d.deshace_id = c.operacion_id)
  `.execute(tx);
  return rows[0]?.total ?? 0n;
}
