import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Los insumos del negocio, con lo que hay de cada uno en una sucursal. */

export interface InsumoGuardado {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: string;
  /** Nula: no se le lleva cuenta. */
  readonly existencia: string | null;
  /** Diezmilésimas de centavo por unidad. Nulo: todavía no se sabe. */
  readonly costo: number | null;
  readonly gratis: boolean;
  /** Puesto a mano. Nulo: sale de lo que se gasta. */
  readonly minimo: string | null;
  readonly categoria: string | null;
  readonly lugar: { readonly id: string; readonly nombre: string; readonly orden: number } | null;
  readonly proveedor: {
    readonly id: string;
    readonly nombre: string;
    /** 1 es lunes y 7 es domingo. */
    readonly pasa: readonly number[];
  } | null;
  readonly presentaciones: readonly { readonly id: string; readonly nombre: string; readonly trae: string }[];
  readonly version: number;
  readonly activo: boolean;
}

const COSTO = sql`case when i.costo_exacto_dmc > 0 then i.costo_exacto_dmc when i.gratis then 0 end::float8`;
const GRATIS = sql`(i.gratis and i.costo_exacto_dmc = 0)`;

/** Los activos, y también los archivados que alguna receta siga usando. Con `insumoId`, sólo ése. */
export async function leerInsumos(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  insumoId: string | null = null,
): Promise<readonly InsumoGuardado[]> {
  const { rows } = await sql<InsumoGuardado>`
    select i.id, i.nombre, i.unidad_base as unidad, ${COSTO} as costo, ${GRATIS} as gratis, i.version, i.activo,
           case when i.lleva_cuenta then trim_scale(coalesce(e.cantidad, 0))::text end as existencia,
           case when i.stock_minimo > 0 then trim_scale(i.stock_minimo)::text end as minimo,
           c.nombre as categoria,
           case when z.id is not null then
             jsonb_build_object('id', z.id, 'nombre', z.nombre, 'orden', z.orden) end as lugar,
           case when p.id is not null then
             jsonb_build_object('id', p.id, 'nombre', p.nombre, 'pasa', to_jsonb(p.dia_visita)) end as proveedor,
           coalesce(q.son, '[]'::jsonb) as presentaciones
      from insumos i
      left join categorias c on c.id = i.categoria_id
      left join zonas_anaquel z on z.id = i.zona_id and z.activa
      left join proveedores p on p.id = i.proveedor_id and p.activo
      left join lateral (
        select sum(x.cantidad) as cantidad
          from existencias x
          join almacenes a on a.id = x.almacen_id and a.sucursal_id = ${sucursalId}
         where x.insumo_id = i.id
      ) e on true
      left join lateral (
        select jsonb_agg(jsonb_build_object('id', s.id, 'nombre', s.nombre, 'trae', trim_scale(s.trae)::text)
                 order by s.usada_en desc nulls last, s.created_at, s.nombre) as son
          from insumo_presentaciones s
         where s.insumo_id = i.id and s.activa
      ) q on true
     where i.organizacion_id = ${organizacionId}
       and (${insumoId}::uuid is null or i.id = ${insumoId}::uuid)
       and (i.activo or ${insumoId}::uuid is not null
            or exists (select 1 from recetas r where r.insumo_id = i.id and r.activa)
            or exists (select 1 from preparacion_renglones r where r.insumo_id = i.id))
     order by public.clave_texto(i.nombre), i.id
  `.execute(tx);
  return rows;
}

export interface InsumoApartado {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: string;
  readonly costo: number | null;
  readonly gratis: boolean;
  readonly llevaCuenta: boolean;
  readonly version: number;
  readonly activo: boolean;
  /** El que se quedó, si se unieron. */
  readonly unidoCon: string | null;
}

/**
 * Juntar dos insumos espera a lo que se está vendiendo, contando o mermando, y al revés: si no, se movería el que ya se
 * fue, donde nadie lo ve. Va antes de leer los insumos.
 */
export async function apartarUniones(tx: Transaccion, organizacionId: string, para: 'mover' | 'unir'): Promise<void> {
  const cual = sql`hashtext('morphiqpos.inventario.union'), hashtext(${organizacionId})`;
  await (para === 'unir' ? sql`select pg_advisory_xact_lock(${cual})` : sql`select pg_advisory_xact_lock_shared(${cual})`).execute(tx);
}

/** Unos insumos, apartados en orden: nadie más les cambia el costo ni sus datos mientras tanto. */
export async function apartarInsumos(
  tx: Transaccion,
  organizacionId: string,
  insumoIds: readonly string[],
): Promise<readonly InsumoApartado[]> {
  const { rows } = await sql<InsumoApartado>`
    select i.id, i.nombre, i.unidad_base as unidad, ${COSTO} as costo, ${GRATIS} as gratis,
           i.lleva_cuenta as "llevaCuenta", i.version, i.activo,
           (select o.nombre from insumos o where o.id = i.unido_a) as "unidoCon"
      from insumos i
     where i.organizacion_id = ${organizacionId} and i.id = any(${insumoIds as string[]}::uuid[])
     order by i.id
       for no key update of i
  `.execute(tx);
  return rows;
}

export interface Llamado {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: string;
  readonly activo: boolean;
  /** Cierto: ese nombre era de uno que se unió a éste. */
  readonly porUnion: boolean;
}

/**
 * El que tenga ese nombre, sin contar acentos ni mayúsculas. También los archivados. Si se unió a otro, el que se
 * quedó: ése es el que tiene la existencia y la historia.
 */
export async function insumoLlamado(
  tx: Transaccion,
  organizacionId: string,
  nombre: string,
): Promise<Llamado | undefined> {
  const { rows } = await sql<Llamado>`
    with recursive va as (
      select id, nombre, unidad_base, activo, unido_a, 0 as pasos from insumos
       where organizacion_id = ${organizacionId} and public.clave_texto(nombre) = public.clave_texto(${nombre})
      union all
      select i.id, i.nombre, i.unidad_base, i.activo, i.unido_a, va.pasos + 1
        from va join insumos i on i.id = va.unido_a
    )
    select id, nombre, unidad_base as unidad, activo, pasos > 0 as "porUnion" from va where unido_a is null
  `.execute(tx);
  return rows[0];
}

export interface DatosDelInsumo {
  readonly nombre: string;
  readonly unidad: string;
  readonly categoriaId?: string | null;
  readonly lugarId?: string | null;
  readonly proveedorId?: string | null;
  readonly minimo?: string | null;
  readonly llevaCuenta?: boolean;
}

const enColumnas = (datos: DatosDelInsumo) => ({
  nombre: datos.nombre,
  unidad_base: datos.unidad,
  ...(datos.categoriaId === undefined ? {} : { categoria_id: datos.categoriaId }),
  ...(datos.lugarId === undefined ? {} : { zona_id: datos.lugarId }),
  ...(datos.proveedorId === undefined ? {} : { proveedor_id: datos.proveedorId }),
  // El motor viejo pide que lo crítico no pase del mínimo.
  ...(datos.minimo === undefined ? {} : { stock_minimo: datos.minimo ?? '0', stock_critico: '0' }),
  ...(datos.llevaCuenta === undefined ? {} : { lleva_cuenta: datos.llevaCuenta }),
});

/** Nulo: ya hay uno con ese nombre. Si otra persona lo está dando de alta, espera a ver si se guarda. */
export async function crearInsumo(
  tx: Transaccion,
  organizacionId: string,
  datos: DatosDelInsumo,
): Promise<string | null> {
  const nuevo = await tx
    .insertInto('insumos')
    .values({ organizacion_id: organizacionId, ...enColumnas(datos) })
    .onConflict((si) => si.doNothing())
    .returning('id')
    .executeTakeFirst();
  return nuevo?.id ?? null;
}

/** Cambia sus datos, o lo regresa si estaba archivado. */
export async function cambiarInsumo(
  tx: Transaccion,
  organizacionId: string,
  insumoId: string,
  datos: DatosDelInsumo,
): Promise<void> {
  await tx
    .updateTable('insumos')
    .set((eb) => ({ ...enColumnas(datos), activo: true, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', insumoId)
    .execute();
}

export async function activarInsumo(
  tx: Transaccion,
  organizacionId: string,
  insumoId: string,
  activo: boolean,
): Promise<void> {
  await tx
    .updateTable('insumos')
    .set((eb) => ({ activo, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', insumoId)
    .execute();
}

/** El costo por unidad, en diezmilésimas de centavo. Nulo: no se sabe. Cero: es gratis. */
export async function ponerCosto(
  tx: Transaccion,
  organizacionId: string,
  insumoId: string,
  costo: number | null,
): Promise<void> {
  const exacto = BigInt(costo ?? 0);
  await tx
    .updateTable('insumos')
    .set((eb) => ({
      costo_exacto_dmc: exacto,
      costo_unitario_centavos: (exacto + 5_000n) / 10_000n,
      gratis: costo === 0,
      version: eb('version', '+', 1),
    }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', insumoId)
    .execute();
}

/** Las presentaciones de un insumo, tal como quedan. Las que ya no están se apagan: sus compras las nombran. */
export async function guardarPresentaciones(
  tx: Transaccion,
  organizacionId: string,
  insumoId: string,
  presentaciones: readonly { readonly nombre: string; readonly trae: string }[],
): Promise<void> {
  const nuevas = JSON.stringify(presentaciones);
  await sql`
    update insumo_presentaciones s set activa = false
     where s.insumo_id = ${insumoId} and s.organizacion_id = ${organizacionId} and s.activa
       and not exists (
         select 1 from jsonb_to_recordset(${nuevas}::jsonb) as n(nombre text, trae numeric)
          where public.clave_texto(n.nombre) = public.clave_texto(s.nombre) and n.trae = s.trae)
  `.execute(tx);
  await sql`
    insert into insumo_presentaciones (organizacion_id, insumo_id, nombre, trae)
    select ${organizacionId}, ${insumoId}, n.nombre, n.trae
      from jsonb_to_recordset(${nuevas}::jsonb) as n(nombre text, trae numeric)
     where not exists (
       select 1 from insumo_presentaciones s
        where s.insumo_id = ${insumoId} and s.activa and public.clave_texto(s.nombre) = public.clave_texto(n.nombre))
  `.execute(tx);
}

/**
 * La presentación en que llegó, y desde ahora la que se propone primero. Si no es ninguna de las suyas, se le
 * agrega. Lo que trajo esta vez se queda en la compra: no cambia lo que dice traer.
 */
export async function usarPresentacion(
  tx: Transaccion,
  organizacionId: string,
  insumoId: string,
  { id, nombre, trae }: { readonly id: string | null; readonly nombre: string; readonly trae: string },
  ahora: Date,
): Promise<string> {
  const { rows } = await sql<{ id: string }>`
    update insumo_presentaciones set usada_en = ${ahora}
     where organizacion_id = ${organizacionId} and insumo_id = ${insumoId} and activa
       and (id = ${id} or (${id}::uuid is null and public.clave_texto(nombre) = public.clave_texto(${nombre})))
    returning id
  `.execute(tx);
  if (rows[0] !== undefined) return rows[0].id;
  const nueva = await tx
    .insertInto('insumo_presentaciones')
    .values({ organizacion_id: organizacionId, insumo_id: insumoId, nombre, trae, usada_en: ahora })
    .onConflict((oc) => oc.doNothing())
    .returning('id')
    .executeTakeFirst();
  if (nueva !== undefined) return nueva.id;
  // La que mandó ya no está, pero hay otra que se llama igual.
  return usarPresentacion(tx, organizacionId, insumoId, { id: null, nombre, trae }, ahora);
}

/** Los que no tenían proveedor se quedan con éste. Al que ya tenía no se le cambia: esta vez se compró en otro lado. */
export async function loTrae(
  tx: Transaccion,
  organizacionId: string,
  insumoIds: readonly string[],
  proveedorId: string,
): Promise<void> {
  await tx
    .updateTable('insumos')
    .set({ proveedor_id: proveedorId })
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...insumoIds])
    .where('proveedor_id', 'is', null)
    .execute();
}

/** La categoría de insumos con ese nombre. Si no existe, se crea. */
export async function categoriaDeInsumos(
  tx: Transaccion,
  organizacionId: string,
  nombre: string,
): Promise<string> {
  const buscar = async () => {
    const { rows } = await sql<{ id: string }>`
      select id from categorias
       where organizacion_id = ${organizacionId} and tipo = 'insumo'
         and public.clave_texto(nombre) = public.clave_texto(${nombre})
       order by activa desc, created_at limit 1
    `.execute(tx);
    return rows[0]?.id;
  };
  const hay = await buscar();
  if (hay !== undefined) {
    await tx.updateTable('categorias').set({ activa: true }).where('id', '=', hay).where('activa', '=', false).execute();
    return hay;
  }
  const { id } = await tx
    .insertInto('categorias')
    .values({ organizacion_id: organizacionId, tipo: 'insumo', nombre })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** ¿Es de este negocio y está activo? Un lugar del estante, además, de esta sucursal o de todas. */
export async function esDelNegocio(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  que: { readonly lugarId: string | null; readonly proveedorId: string | null },
): Promise<{ readonly lugar: boolean; readonly proveedor: boolean }> {
  const { rows } = await sql<{ lugar: boolean; proveedor: boolean }>`
    select ${que.lugarId}::uuid is null or exists (
             select 1 from zonas_anaquel where id = ${que.lugarId}::uuid and organizacion_id = ${organizacionId}
                and activa and (sucursal_id is null or sucursal_id = ${sucursalId})) as lugar,
           ${que.proveedorId}::uuid is null or exists (
             select 1 from proveedores where id = ${que.proveedorId}::uuid
                and organizacion_id = ${organizacionId} and activo) as proveedor
  `.execute(tx);
  return rows[0] ?? { lugar: false, proveedor: false };
}

/** ¿Ya tiene historia? Entonces su unidad no se cambia: lo guardado quedaría en otra. */
export async function tieneHistoria(tx: Transaccion, organizacionId: string, insumoId: string): Promise<boolean> {
  const { rows } = await sql<{ si: boolean }>`
    select exists (select 1 from movimientos_stock where organizacion_id = ${organizacionId} and insumo_id = ${insumoId})
        or exists (select 1 from recetas where insumo_id = ${insumoId})
        or exists (select 1 from preparacion_renglones where insumo_id = ${insumoId})
        or exists (select 1 from compra_lineas where insumo_id = ${insumoId})
        or exists (select 1 from insumos where id = ${insumoId} and costo_exacto_dmc > 0) as si
  `.execute(tx);
  return rows[0]?.si ?? false;
}

/** Los nombres de lo que lleva a todos esos insumos a la vez: platillos, preparaciones y opciones. */
export async function loQueLleva(
  tx: Transaccion,
  organizacionId: string,
  insumoIds: readonly string[],
): Promise<readonly string[]> {
  const { rows } = await sql<{ nombre: string }>`
    select p.nombre from recetas r join productos p on p.id = r.producto_id and p.activo
     where r.organizacion_id = ${organizacionId} and r.activa and r.insumo_id = any(${insumoIds as string[]}::uuid[])
     group by p.id, p.nombre having count(distinct r.insumo_id) = ${insumoIds.length}
    union all
    select p.nombre from preparacion_renglones r join preparaciones p on p.id = r.preparacion_id and p.activa
     where r.organizacion_id = ${organizacionId} and r.insumo_id = any(${insumoIds as string[]}::uuid[])
     group by p.id, p.nombre having count(distinct r.insumo_id) = ${insumoIds.length}
    union all
    select g.nombre || ' · ' || o.nombre from opcion_gasta s
      join modificador_opciones o on o.id = s.opcion_id and o.activa
      join modificadores g on g.id = o.modificador_id and g.activo
     where s.organizacion_id = ${organizacionId} and s.insumo_id = any(${insumoIds as string[]}::uuid[])
     group by o.id, o.nombre, g.nombre having count(distinct s.insumo_id) = ${insumoIds.length}
     order by nombre
  `.execute(tx);
  return rows.map((una) => una.nombre);
}

/**
 * Cambia un insumo por otro en las recetas y en lo que gastan las opciones. Devuelve los renglones que cambió. Las que ya llevan el otro se quedan
 * como están: sólo pasa en lo archivado, que nadie vende.
 */
export async function cambiarEnRecetas(
  tx: Transaccion,
  organizacionId: string,
  { de, por, renglones }: { readonly de: string; readonly por: string; readonly renglones?: readonly string[] },
): Promise<readonly string[]> {
  const solo = (renglones ?? null) as string[] | null;
  const { rows } = await sql<{ id: string }>`
    with r as (
      update recetas r set insumo_id = ${por}
       where organizacion_id = ${organizacionId} and insumo_id = ${de}
         and not exists (select 1 from recetas o where o.producto_id = r.producto_id and o.insumo_id = ${por})
         and (${solo}::uuid[] is null or id = any(${solo}::uuid[]))
      returning id
    ), p as (
      update preparacion_renglones r set insumo_id = ${por}
       where organizacion_id = ${organizacionId} and insumo_id = ${de}
         and not exists (select 1 from preparacion_renglones o
                          where o.preparacion_id = r.preparacion_id and o.insumo_id = ${por})
         and (${solo}::uuid[] is null or id = any(${solo}::uuid[]))
      returning id
    ), g as (
      update opcion_gasta s set insumo_id = ${por}
       where organizacion_id = ${organizacionId} and insumo_id = ${de}
         and not exists (select 1 from opcion_gasta o where o.opcion_id = s.opcion_id and o.insumo_id = ${por})
         and (${solo}::uuid[] is null or opcion_id = any(${solo}::uuid[]))
      returning opcion_id
    )
    select id from r union all select id from p union all select opcion_id from g
  `.execute(tx);
  return rows.map((una) => una.id);
}

/** Lo archiva y dice con cuál se quedó su historia. Nulo: vuelve a ser el de antes. */
export async function unirCon(
  tx: Transaccion,
  organizacionId: string,
  insumoId: string,
  otroId: string | null,
): Promise<void> {
  await tx
    .updateTable('insumos')
    .set((eb) => ({ unido_a: otroId, activo: otroId === null, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', insumoId)
    .execute();
}

/** Lo que hay de unos insumos en cada almacén del negocio. */
export async function enCadaAlmacen(
  tx: Transaccion,
  organizacionId: string,
  insumoIds: readonly string[],
): Promise<readonly { readonly insumoId: string; readonly almacenId: string; readonly cantidad: string }[]> {
  const { rows } = await sql<{ insumoId: string; almacenId: string; cantidad: string }>`
    select insumo_id as "insumoId", almacen_id as "almacenId", trim_scale(cantidad)::text as cantidad
      from existencias
     where organizacion_id = ${organizacionId} and insumo_id = any(${insumoIds as string[]}::uuid[])
     order by almacen_id, insumo_id
       for update
  `.execute(tx);
  return rows;
}
