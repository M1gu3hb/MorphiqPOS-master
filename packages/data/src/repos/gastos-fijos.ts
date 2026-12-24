import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Las categorías de gasto que escribió el negocio, y los gastos que se repiten. */

export async function leerCategorias(
  tx: Transaccion,
  organizacionId: string,
): Promise<readonly { readonly id: string; readonly nombre: string }[]> {
  return tx
    .selectFrom('categorias_de_gasto')
    .select(['id', 'nombre'])
    .where('organizacion_id', '=', organizacionId)
    .where('activa', '=', true)
    .orderBy('nombre')
    .execute();
}

/** Crea una, o le cambia el nombre. Nulo: ya no existe. */
export async function guardarCategoria(
  tx: Transaccion,
  organizacionId: string,
  { id, nombre }: { readonly id: string | null; readonly nombre: string },
): Promise<string | null> {
  if (id === null) {
    const nueva = await tx
      .insertInto('categorias_de_gasto')
      .values({ organizacion_id: organizacionId, nombre })
      .returning('id')
      .executeTakeFirstOrThrow();
    return nueva.id;
  }
  const cambiada = await tx
    .updateTable('categorias_de_gasto')
    .set({ nombre })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .where('activa', '=', true)
    .returning('id')
    .executeTakeFirst();
  return cambiada?.id ?? null;
}

export interface FijoGuardado {
  readonly id: string;
  readonly concepto: string;
  readonly categoriaId: string | null;
  /** Lo de la última vez; si nunca se ha pagado, lo que se escribió al crearlo. */
  readonly ultimo: bigint | null;
  readonly cada: 'semana' | 'mes';
  readonly dia: number;
  readonly desde: string;
  readonly pagadoEl: string | null;
}

export async function leerFijos(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  zona: string,
): Promise<readonly FijoGuardado[]> {
  const { rows } = await sql<FijoGuardado>`
    select f.id, f.concepto, f.categoria_id as "categoriaId", coalesce(g.monto_centavos, f.ultimo_centavos) as ultimo,
           f.cada, f.dia, to_char(f.created_at at time zone ${zona}, 'YYYY-MM-DD') as desde,
           to_char(g.fecha, 'YYYY-MM-DD') as "pagadoEl"
      from gastos_fijos f
      left join lateral (
        select g.monto_centavos, g.fecha from gastos g
         where g.fijo_id = f.id and not exists (select 1 from operaciones d where d.deshace_id = g.operacion_id)
         order by g.fecha desc, g.created_at desc limit 1) g on true
     where f.organizacion_id = ${organizacionId} and f.sucursal_id = ${sucursalId} and f.activo
     order by f.concepto, f.id
  `.execute(tx);
  return rows;
}

/** Uno, apartado: dos personas no lo pagan a la vez. Nulo: ya no existe. */
export async function apartarFijo(
  tx: Transaccion,
  organizacionId: string,
  id: string,
): Promise<Pick<FijoGuardado, 'concepto' | 'cada' | 'dia'> | null> {
  const { rows } = await sql<Pick<FijoGuardado, 'concepto' | 'cada' | 'dia'>>`
    select concepto, cada, dia from gastos_fijos
     where organizacion_id = ${organizacionId} and id = ${id}
       for no key update
  `.execute(tx);
  return rows[0] ?? null;
}

export interface PagoDelFijo {
  readonly id: string;
  readonly fecha: string;
  readonly total: bigint;
}

/** Los gastos que siguen valiendo de uno fijo, a tantos días de esa fecha. */
export async function pagosDelFijo(
  tx: Transaccion,
  organizacionId: string,
  id: string,
  { fecha, dias }: { readonly fecha: string; readonly dias: number },
): Promise<readonly PagoDelFijo[]> {
  const { rows } = await sql<PagoDelFijo>`
    select g.id, to_char(g.fecha, 'YYYY-MM-DD') as fecha, g.monto_centavos as total
      from gastos g
     where g.organizacion_id = ${organizacionId} and g.fijo_id = ${id}
       and g.fecha between ${fecha}::date - ${dias}::int and ${fecha}::date + ${dias}::int
       and not exists (select 1 from operaciones d where d.deshace_id = g.operacion_id)
     order by g.fecha desc, g.created_at desc
  `.execute(tx);
  return rows;
}

export interface DatosDelFijo {
  readonly concepto: string;
  readonly categoriaId: string | null;
  readonly ultimo: bigint | null;
  readonly cada: 'semana' | 'mes';
  readonly dia: number;
}

/** Crea uno, o lo cambia. Nulo: ya no existe. */
export async function guardarFijo(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  id: string | null,
  datos: DatosDelFijo,
  ahora: Date,
): Promise<string | null> {
  const columnas = {
    concepto: datos.concepto,
    categoria_id: datos.categoriaId,
    ultimo_centavos: datos.ultimo,
    cada: datos.cada,
    dia: datos.dia,
    updated_at: ahora,
  };
  if (id === null) {
    const nuevo = await tx
      .insertInto('gastos_fijos')
      .values({ organizacion_id: organizacionId, sucursal_id: sucursalId, created_at: ahora, ...columnas })
      .returning('id')
      .executeTakeFirstOrThrow();
    return nuevo.id;
  }
  const cambiado = await tx
    .updateTable('gastos_fijos')
    .set(columnas)
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('id', '=', id)
    .where('activo', '=', true)
    .returning('id')
    .executeTakeFirst();
  return cambiado?.id ?? null;
}

export async function archivarFijo(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  id: string,
): Promise<boolean> {
  const archivado = await tx
    .updateTable('gastos_fijos')
    .set({ activo: false })
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('id', '=', id)
    .where('activo', '=', true)
    .returning('id')
    .executeTakeFirst();
  return archivado !== undefined;
}

/** ¿Son de este negocio, y siguen activos? Lo que venga nulo no se revisa. */
export async function sonDelNegocio(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  { categoriaId, fijoId }: { readonly categoriaId: string | null; readonly fijoId: string | null },
): Promise<{ readonly categoria: boolean; readonly fijo: boolean }> {
  const { rows } = await sql<{ categoria: boolean; fijo: boolean }>`
    select ${categoriaId}::uuid is null or exists (
             select 1 from categorias_de_gasto where id = ${categoriaId} and organizacion_id = ${organizacionId} and activa) as categoria,
           ${fijoId}::uuid is null or exists (
             select 1 from gastos_fijos where id = ${fijoId} and organizacion_id = ${organizacionId}
                and sucursal_id = ${sucursalId} and activo) as fijo
  `.execute(tx);
  return rows[0] ?? { categoria: false, fijo: false };
}
