import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { DiaDelNegocio } from './inventario.ts';

/**
 * Las compras y los gastos, y lo que se ha pagado de cada uno.
 *
 * Lo que se debe siempre se calcula: el total menos los pagos que siguen en pie. Un pago deja de contar cuando
 * se deshace la operación que lo hizo. Lo del motor viejo no trae operación, y su deuda se lleva allá.
 */

export type TipoDePapel = 'compra' | 'gasto';
export type Forma = 'efectivo' | 'transferencia' | 'tarjeta' | 'de_su_bolsa';

export interface PapelGuardado {
  readonly tipo: TipoDePapel;
  readonly id: string;
  readonly operacionId: string | null;
  readonly proveedorId: string | null;
  readonly proveedor: string | null;
  readonly folio: string | null;
  /** El concepto de un gasto. */
  readonly concepto: string | null;
  readonly categoria: string | null;
  readonly fecha: string;
  readonly vence: string | null;
  readonly total: bigint;
  readonly debe: bigint;
  readonly formas: readonly Forma[];
  readonly conFoto: boolean;
  readonly deshecho: boolean;
}

/** Lo que no se ha deshecho. Con `null` es del motor viejo, que borra en vez de deshacer. */
const enPie = (operacion: RawBuilder<unknown>) =>
  sql`not exists (select 1 from operaciones d where d.deshace_id = ${operacion})`;

/** Las dos tablas como una sola: cada papel con su deuda. */
const PAPELES = sql`
  (select p.*,
          case when p.deshecho or p."operacionId" is null then 0 else p.total - coalesce(h.pagado, 0) end as debe,
          coalesce(h.formas, p.antes) as formas
     from (
       select 'compra' as tipo, c.id, c.organizacion_id, c.sucursal_id, c.operacion_id as "operacionId",
              c.proveedor_id as "proveedorId", nullif(btrim(coalesce(v.nombre, c.proveedor_nombre)), '') as proveedor,
              c.factura_folio as folio, null as concepto, null as categoria, c.fecha, c.vence_en as vence,
              c.total_centavos as total, c.foto is not null as "conFoto", c.created_at,
              not ${enPie(sql`c.operacion_id`)} as deshecho,
              array_remove(array[case when c.operacion_id is null then c.metodo_pago end], null) as antes
         from compras c left join proveedores v on v.id = c.proveedor_id
       union all
       select 'gasto', g.id, g.organizacion_id, g.sucursal_id, g.operacion_id, null, null, null, g.descripcion,
              k.nombre, g.fecha, g.vence_en, g.monto_centavos, g.foto is not null, g.created_at,
              not ${enPie(sql`g.operacion_id`)},
              array_remove(array[case when g.operacion_id is null then g.metodo_pago end], null)
         from gastos g left join categorias_de_gasto k on k.id = g.categoria_id) p
     left join lateral (
       select sum(h.centavos) as pagado, array_agg(distinct h.forma) as formas
         from pagos_de_papeles h
        where (h.compra_id = p.id or h.gasto_id = p.id) and ${enPie(sql`h.operacion_id`)}) h on true) p`;

const COLUMNAS = sql`
  p.tipo, p.id, p."operacionId", p."proveedorId", p.proveedor, p.folio, p.concepto, p.categoria,
  to_char(p.fecha, 'YYYY-MM-DD') as fecha, to_char(p.vence, 'YYYY-MM-DD') as vence,
  p.total::bigint as total, p.debe::bigint as debe, p.formas, p."conFoto", p.deshecho`;

export interface Pagina {
  readonly papeles: readonly PapelGuardado[];
  readonly sigue: string | null;
}

/** De lo más nuevo a lo más viejo, por el día de la nota. `desde` es el `sigue` de la página anterior. */
export async function leerPapeles(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  cuantos: number,
  desde: string | null,
): Promise<Pagina> {
  const [fecha, escrito, id] = desde?.split('|') ?? [];
  const { rows } = await sql<PapelGuardado & { lugar: string }>`
    select ${COLUMNAS}, to_char(p.fecha, 'YYYY-MM-DD') || '|' || p.created_at::text || '|' || p.id as lugar
      from ${PAPELES}
     where p.organizacion_id = ${organizacionId} and p.sucursal_id = ${sucursalId}
       and (${desde}::text is null
            or (p.fecha, p.created_at, p.id) < (${fecha ?? null}::date, ${escrito ?? null}::timestamptz, ${id ?? null}::uuid))
     order by p.fecha desc, p.created_at desc, p.id desc
     limit ${cuantos + 1}
  `.execute(tx);
  const papeles = rows.slice(0, cuantos);
  return { papeles, sigue: rows.length > cuantos ? (papeles.at(-1)?.lugar ?? null) : null };
}

/** Lo que falta pagar en una sucursal. El que vence primero, primero. */
export async function porPagar(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  proveedorId: string | null = null,
): Promise<readonly PapelGuardado[]> {
  const { rows } = await sql<PapelGuardado>`
    select ${COLUMNAS}
      from ${PAPELES}
     where p.organizacion_id = ${organizacionId} and p.sucursal_id = ${sucursalId} and p.debe > 0
       and (${proveedorId}::uuid is null or p."proveedorId" = ${proveedorId})
     order by p.vence nulls last, p.fecha, p.created_at, p.id
  `.execute(tx);
  return rows;
}

/** Aparta unas compras y unos gastos: nadie más les paga ni los deshace mientras tanto. Los lee ya apartados. */
export async function apartarPapeles(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  ids: readonly string[],
): Promise<readonly PapelGuardado[]> {
  const suyos = [...ids];
  await sql`
    select 1 from compras where organizacion_id = ${organizacionId} and id = any(${suyos}::uuid[])
     order by id for no key update`.execute(tx);
  await sql`
    select 1 from gastos where organizacion_id = ${organizacionId} and id = any(${suyos}::uuid[])
     order by id for no key update`.execute(tx);
  const { rows } = await sql<PapelGuardado>`
    select ${COLUMNAS}
      from ${PAPELES}
     where p.organizacion_id = ${organizacionId} and p.sucursal_id = ${sucursalId} and p.id = any(${suyos}::uuid[])
     order by p.vence nulls last, p.fecha, p.created_at, p.id
  `.execute(tx);
  return rows;
}

/** Lo que nació con esa operación. */
export async function papelDe(tx: Transaccion, organizacionId: string, operacionId: string): Promise<string | null> {
  const { rows } = await sql<{ id: string }>`
    select id from compras where organizacion_id = ${organizacionId} and operacion_id = ${operacionId}
    union all
    select id from gastos where organizacion_id = ${organizacionId} and operacion_id = ${operacionId}
  `.execute(tx);
  return rows[0]?.id ?? null;
}

/** Lo comprado y lo gastado entre dos días, sin contar lo deshecho. */
export async function sumaDelPeriodo(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  desde: string,
  hasta: string,
): Promise<{ readonly compras: bigint; readonly gastos: bigint; readonly cuantos: number }> {
  const { rows } = await sql<{ compras: bigint; gastos: bigint; cuantos: number }>`
    select coalesce(sum(p.total) filter (where p.tipo = 'compra'), 0)::bigint as compras,
           coalesce(sum(p.total) filter (where p.tipo = 'gasto'), 0)::bigint as gastos, count(*)::int as cuantos
      from ${PAPELES}
     where p.organizacion_id = ${organizacionId} and p.sucursal_id = ${sucursalId} and not p.deshecho
       and p.fecha between ${desde}::date and ${hasta}::date
  `.execute(tx);
  return rows[0] ?? { compras: 0n, gastos: 0n, cuantos: 0 };
}

/** La nota de ese proveedor con el mismo folio, si ya se había anotado. */
export async function mismoFolio(
  tx: Transaccion,
  organizacionId: string,
  proveedorId: string,
  folio: string,
): Promise<{ readonly id: string; readonly fecha: string; readonly total: bigint } | undefined> {
  const { rows } = await sql<{ id: string; fecha: string; total: bigint }>`
    select c.id, to_char(c.fecha, 'YYYY-MM-DD') as fecha, c.total_centavos as total
      from compras c
     where c.organizacion_id = ${organizacionId} and c.proveedor_id = ${proveedorId}
       and lower(btrim(c.factura_folio)) = lower(btrim(${folio})) and ${enPie(sql`c.operacion_id`)}
     order by c.created_at desc limit 1
  `.execute(tx);
  return rows[0];
}

export interface CompraNueva {
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly operacionId: string;
  readonly empleadoId: string;
  readonly proveedor: { readonly id: string; readonly nombre: string } | null;
  readonly fecha: string;
  readonly folio: string | null;
  readonly total: bigint;
  readonly descuento: bigint;
  readonly vence: string | null;
  readonly foto: string | null;
  readonly formas: readonly Forma[];
  readonly renglones: readonly {
    readonly insumoId: string;
    readonly nombre: string;
    readonly presentacionId: string | null;
    /** Cuántas llegaron, cómo se llama cada una y lo que trae. */
    readonly cuantas: string;
    readonly de: string;
    readonly trae: string;
    readonly cantidad: string;
    readonly total: bigint;
  }[];
}

/** El motor viejo sólo conoce tres formas y una por papel. */
const comoAntes = (formas: readonly Forma[]) => {
  const [forma, otra] = new Set(formas);
  return forma === undefined || otra !== undefined || forma === 'de_su_bolsa' ? null : forma;
};

export async function crearCompra(tx: Transaccion, nueva: CompraNueva): Promise<string> {
  const { id } = await tx
    .insertInto('compras')
    .values({
      organizacion_id: nueva.organizacionId,
      sucursal_id: nueva.sucursalId,
      operacion_id: nueva.operacionId,
      empleado_id: nueva.empleadoId,
      proveedor_id: nueva.proveedor?.id ?? null,
      proveedor_nombre: nueva.proveedor?.nombre ?? '',
      fecha: nueva.fecha,
      factura_folio: nueva.folio,
      total_centavos: nueva.total,
      descuento_centavos: nueva.descuento,
      metodo_pago: comoAntes(nueva.formas),
      vence_en: nueva.vence,
      foto: nueva.foto,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  await tx
    .insertInto('compra_lineas')
    .values(
      nueva.renglones.map((uno) => ({
        organizacion_id: nueva.organizacionId,
        compra_id: id,
        insumo_id: uno.insumoId,
        insumo_nombre: uno.nombre,
        presentacion_id: uno.presentacionId,
        cantidad_capturada: uno.cuantas,
        unidad_capturada: uno.de,
        equivalencia: uno.trae,
        cantidad: uno.cantidad,
        costo_total_centavos: uno.total,
      })),
    )
    .execute();
  return id;
}

export async function crearGasto(
  tx: Transaccion,
  nuevo: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly operacionId: string;
    readonly empleadoId: string;
    readonly concepto: string;
    readonly categoriaId: string | null;
    readonly fijoId: string | null;
    readonly fecha: string;
    readonly total: bigint;
    readonly vence: string | null;
    readonly foto: string | null;
    readonly formas: readonly Forma[];
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('gastos')
    .values({
      organizacion_id: nuevo.organizacionId,
      sucursal_id: nuevo.sucursalId,
      operacion_id: nuevo.operacionId,
      empleado_id: nuevo.empleadoId,
      descripcion: nuevo.concepto,
      categoria_id: nuevo.categoriaId,
      fijo_id: nuevo.fijoId,
      fecha: nuevo.fecha,
      monto_centavos: nuevo.total,
      vence_en: nuevo.vence,
      foto: nuevo.foto,
      // El motor viejo los exige, con sus propias listas. Lo de verdad está en `categoria_id` y en sus pagos.
      categoria: 'otro',
      metodo_pago: comoAntes(nuevo.formas) ?? 'transferencia',
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export async function moverVencimiento(
  tx: Transaccion,
  organizacionId: string,
  { tipo, id }: Pick<PapelGuardado, 'tipo' | 'id'>,
  vence: string,
): Promise<void> {
  await tx
    .updateTable(tipo === 'compra' ? 'compras' : 'gastos')
    .set({ vence_en: vence })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .execute();
}

/** Lo que se paga de cada papel. El efectivo es un solo movimiento de caja, aunque pague varios. */
export async function anotarPagos(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
  pago: {
    readonly forma: Forma;
    readonly movimientoId: string | null;
    readonly referencia: string | null;
    readonly quien: string | null;
    readonly ahora: Date;
  },
  reparto: readonly { readonly tipo: TipoDePapel; readonly id: string; readonly centavos: bigint }[],
): Promise<void> {
  await tx
    .insertInto('pagos_de_papeles')
    .values(
      reparto.map((uno) => ({
        organizacion_id: organizacionId,
        operacion_id: operacionId,
        compra_id: uno.tipo === 'compra' ? uno.id : null,
        gasto_id: uno.tipo === 'gasto' ? uno.id : null,
        forma: pago.forma,
        centavos: uno.centavos,
        movimiento_caja_id: pago.movimientoId,
        referencia: pago.referencia,
        quien: pago.quien,
        created_at: pago.ahora,
      })),
    )
    .execute();
}

/** ¿Se le pagó algo después, con otra operación que sigue en pie? */
export async function tieneAbonos(tx: Transaccion, papelId: string, operacionId: string): Promise<boolean> {
  const { rows } = await sql`
    select 1 from pagos_de_papeles h
     where (h.compra_id = ${papelId} or h.gasto_id = ${papelId}) and h.operacion_id <> ${operacionId}
       and ${enPie(sql`h.operacion_id`)}
     limit 1
  `.execute(tx);
  return rows.length > 0;
}

/** El efectivo que sacó una operación: de qué caja y cuánto. */
export async function efectivoDe(
  tx: Transaccion,
  organizacionId: string,
  operacionId: string,
): Promise<readonly { readonly movimientoId: string; readonly cajaId: string }[]> {
  const { rows } = await sql<{ movimientoId: string; cajaId: string }>`
    select distinct m.id as "movimientoId", m.sesion_caja_id as "cajaId"
      from pagos_de_papeles h join movimientos_caja m on m.id = h.movimiento_caja_id
     where h.organizacion_id = ${organizacionId} and h.operacion_id = ${operacionId}
     order by m.sesion_caja_id, m.id
  `.execute(tx);
  return rows;
}

/** Lo que se pagó después de recibir la nota, desde ese día de trabajo: el mismo del corte. Lo más nuevo primero. */
export async function pagadosDesde(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  { zona, horaCambio }: Pick<DiaDelNegocio, 'zona' | 'horaCambio'>,
  desde: string,
): Promise<
  readonly {
    readonly operacionId: string;
    readonly aQuien: string;
    readonly fecha: string;
    readonly centavos: bigint;
    readonly forma: Forma;
    readonly deshecho: boolean;
  }[]
> {
  const dia = sql`((o.hecha_en at time zone ${zona}) - ${horaCambio}::time::interval)::date`;
  const { rows } = await sql<{
    operacionId: string;
    aQuien: string;
    fecha: string;
    centavos: bigint;
    forma: Forma;
    deshecho: boolean;
  }>`
    select o.id as "operacionId", min(coalesce(v.nombre, nullif(btrim(c.proveedor_nombre), ''), g.descripcion, 'Sin proveedor')) as "aQuien",
           to_char(${dia}, 'YYYY-MM-DD') as fecha, sum(h.centavos)::bigint as centavos,
           min(h.forma) as forma, not ${enPie(sql`o.id`)} as deshecho
      from operaciones o
      join pagos_de_papeles h on h.operacion_id = o.id
      left join compras c on c.id = h.compra_id
      left join proveedores v on v.id = c.proveedor_id
      left join gastos g on g.id = h.gasto_id
     where o.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId} and o.tipo = 'pago'
       and o.deshace_id is null and ${dia} >= ${desde}::date
     group by o.id
     order by o.hecha_en desc, o.id
  `.execute(tx);
  return rows;
}

/** El mediodía de un día del negocio: la hora de lo que pasó otro día y nadie dijo a qué hora. */
export async function mediodiaDe(tx: Transaccion, dia: string, zona: string): Promise<Date> {
  const { rows } = await sql<{ instante: Date }>`
    select (${dia}::date + time '12:00') at time zone ${zona} as instante`.execute(tx);
  const [fila] = rows;
  if (fila === undefined) throw new Error(`No hay mediodía del ${dia}.`);
  return fila.instante;
}

/** ¿Se le debe algo, en cualquier sucursal? */
export async function seLeDebe(tx: Transaccion, organizacionId: string, proveedorId: string): Promise<boolean> {
  const { rows } = await sql`
    select 1 from ${PAPELES}
     where p.organizacion_id = ${organizacionId} and p."proveedorId" = ${proveedorId} and p.debe > 0 limit 1
  `.execute(tx);
  return rows.length > 0;
}
