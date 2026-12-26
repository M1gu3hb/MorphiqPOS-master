import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Los datos del negocio por fuera: cuántos hay, sacar clientes, traer varios platillos de una vez y dejar en ceros. */

export interface CuantosGuardados {
  readonly ventas: number;
  readonly abiertas: number;
  readonly cortes: number;
  /** Cajas, cortadas o no. */
  readonly cajas: number;
  readonly carta: number;
  readonly mesas: number;
  readonly equipo: number;
  readonly clientes: number;
}

export async function contarDatos(tx: Transaccion, organizacionId: string): Promise<CuantosGuardados> {
  const org = organizacionId;
  const { rows } = await sql<CuantosGuardados>`
    select
      (select count(*) from ordenes where organizacion_id = ${org}
          and estado in ('pagada', 'parcialmente_reembolsada', 'reembolsada'))::int as ventas,
      (select count(*) from ordenes where organizacion_id = ${org}
          and estado not in ('pagada', 'parcialmente_reembolsada', 'reembolsada', 'cancelada'))::int as abiertas,
      (select count(*) from sesiones_caja where organizacion_id = ${org} and cerrada_en is not null)::int as cortes,
      (select count(*) from sesiones_caja where organizacion_id = ${org})::int as cajas,
      (select count(*) from productos p join categorias k on k.id = p.categoria_id
        where p.organizacion_id = ${org} and p.activo and p.destino = 'venta'
          and p.tipo_venta in ('precio_fijo', 'variable_medida') and coalesce(p.unidad_variable, 'kg') <> 'm')::int as carta,
      (select count(*) from mesas where organizacion_id = ${org} and activa)::int as mesas,
      (select count(*) from empleos where organizacion_id = ${org} and activo)::int as equipo,
      (select count(*) from clientes where organizacion_id = ${org} and activo)::int as clientes
  `.execute(tx);
  const [cuantos] = rows;
  if (cuantos === undefined) throw new Error('No se pudo contar lo que hay.');
  return cuantos;
}

export interface NegocioPorDentro {
  readonly nombre: string;
  /** El documento de ajustes, como está. */
  readonly valores: unknown;
  /** Desde cuándo vende de verdad. */
  readonly desde: Date | null;
}

export async function leerNegocio(tx: Transaccion, organizacionId: string): Promise<NegocioPorDentro> {
  const { rows } = await sql<NegocioPorDentro>`
    select o.nombre, c.valores, public.vende_desde(o.id) as desde
      from organizaciones o left join configuracion c on c.organizacion_id = o.id
     where o.id = ${organizacionId}
  `.execute(tx);
  const [negocio] = rows;
  if (negocio === undefined) throw new Error('El negocio de la sesión no existe.');
  return negocio;
}

/** El número que sigue en una serie, sin tomarlo. Nulo si nunca ha dado uno. */
export async function folioQueSigue(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  serie: string,
): Promise<bigint | null> {
  const fila = await tx
    .selectFrom('folios')
    .select('siguiente')
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('serie', '=', serie)
    .executeTakeFirst();
  return fila?.siguiente ?? null;
}

export interface ClienteParaSacar {
  readonly nombre: string;
  readonly telefono: string | null;
  readonly correo: string | null;
  readonly visitas: number;
  readonly gastadoCentavos: bigint;
}

export async function clientesParaSacar(
  tx: Transaccion,
  organizacionId: string,
  cuantos: number,
): Promise<readonly ClienteParaSacar[]> {
  return tx
    .selectFrom('clientes')
    .select(['nombre', 'telefono', 'correo', 'total_visitas as visitas', 'total_consumido_centavos as gastadoCentavos'])
    .where('organizacion_id', '=', organizacionId)
    .where('activo', '=', true)
    .orderBy('nombre')
    .orderBy('id')
    .limit(cuantos)
    .execute();
}

export interface PlatilloTraido {
  readonly id: string;
  readonly nombre: string;
  readonly precio: string;
  readonly seccionId: string;
  readonly area: string;
  readonly estacionId: string | null;
  readonly enPuntoDeVenta: boolean;
  readonly enPortal: boolean;
  readonly enParaLlevar: boolean | null;
  readonly grupoIds: readonly string[];
}

/** Varios platillos de un golpe, al final de su parte de la carta y en el orden en que vienen. */
export async function agregarPlatillos(
  tx: Transaccion,
  organizacionId: string,
  nuevos: readonly PlatilloTraido[],
): Promise<void> {
  if (nuevos.length === 0) return;
  const lista = JSON.stringify(nuevos);
  await sql`
    insert into productos (id, organizacion_id, categoria_id, nombre, precio_venta_centavos, costo_unitario_centavos, area_preparacion,
                           estacion_preparacion_id, estrategia_consumo, visible_en_pos, visible_en_menu_digital, visible_para_llevar,
                           orden_en_categoria)
    select (x.uno ->> 'id')::uuid, ${organizacionId}, (x.uno ->> 'seccionId')::uuid, x.uno ->> 'nombre', (x.uno ->> 'precio')::bigint, 0,
           x.uno ->> 'area', (x.uno ->> 'estacionId')::uuid, 'ninguno', (x.uno ->> 'enPuntoDeVenta')::boolean,
           (x.uno ->> 'enPortal')::boolean, (x.uno ->> 'enParaLlevar')::boolean,
           coalesce((select max(o.orden_en_categoria) + 1 from productos o
                      where o.organizacion_id = ${organizacionId} and o.categoria_id = (x.uno ->> 'seccionId')::uuid), 0)
             + row_number() over (partition by x.uno ->> 'seccionId' order by x.lugar) - 1
      from jsonb_array_elements(${lista}::jsonb) with ordinality as x (uno, lugar)
  `.execute(tx);
  await sql`
    insert into producto_modificadores (organizacion_id, producto_id, modificador_id, orden)
    select ${organizacionId}, (x.uno ->> 'id')::uuid, g.id::uuid, g.lugar - 1
      from jsonb_array_elements(${lista}::jsonb) as x (uno),
           jsonb_array_elements_text(x.uno -> 'grupoIds') with ordinality as g (id, lugar)
  `.execute(tx);
}

/** Saca de la carta los que sigan en ella. Devuelve cuántos. */
export async function quitarPlatillos(tx: Transaccion, organizacionId: string, ids: readonly string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const hecho = await tx
    .updateTable('productos')
    .set((eb) => ({ activo: false, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .where('activo', '=', true)
    .executeTakeFirst();
  return Number(hecho.numUpdatedRows);
}

/** La última carta que se trajo, aunque ya se haya deshecho. */
export async function ultimaTraida(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<{ readonly id: string; readonly llegoEn: Date; readonly deshecha: boolean } | null> {
  const { rows } = await sql<{ id: string; llegoEn: Date; deshecha: boolean }>`
    select o.id, o.created_at as "llegoEn", exists (select 1 from operaciones d where d.deshace_id = o.id) as deshecha
      from operaciones o
     where o.organizacion_id = ${organizacionId} and o.sucursal_id = ${sucursalId} and o.tipo = 'precios'
       and o.deshace_id is null and o.detalle ? 'nuevos'
     order by o.created_at desc, o.id limit 1
  `.execute(tx);
  return rows[0] ?? null;
}

/** Guarda el respaldo y borra lo vendido, o nada. Qué se va lo dice la base: `se_va_en_ceros()`, en la 554. */
export async function dejarEnCeros(
  tx: Transaccion,
  que: {
    readonly organizacionId: string;
    readonly empleadoId: string;
    readonly autorizaId: string;
    readonly ahora: Date;
    readonly primeraCuenta: number;
    readonly primerCorte: number;
  },
): Promise<string> {
  const { rows } = await sql<{ id: string }>`
    select public.dejar_en_ceros(${que.organizacionId}, ${que.empleadoId}, ${que.autorizaId}, ${que.ahora},
                                 ${que.primeraCuenta}, ${que.primerCorte}) as id
  `.execute(tx);
  const [respaldo] = rows;
  if (respaldo === undefined) throw new Error('No se guardó el respaldo.');
  return respaldo.id;
}
