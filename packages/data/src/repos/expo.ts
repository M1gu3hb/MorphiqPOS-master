import type { Rol } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Lo que necesita el guion que llena el negocio de prueba y que ninguna pantalla pide. Nadie más lo usa. */

export interface NegocioDePrueba {
  readonly id: string;
  readonly nombre: string;
  readonly sucursalId: string;
  readonly sucursal: string;
}

/** El negocio de ese nombre corto, con su primera sucursal. */
export async function leerPorSlug(tx: Transaccion, slug: string): Promise<NegocioDePrueba | null> {
  const { rows } = await sql<NegocioDePrueba>`
    select o.id, o.nombre, s.id as "sucursalId", s.nombre as sucursal
      from organizaciones o join sucursales s on s.organizacion_id = o.id and s.activa
     where o.slug = ${slug} and o.activa
     order by s.created_at, s.id limit 1
  `.execute(tx);
  return rows[0] ?? null;
}

/** Lo que ya tiene, para no llenar encima de lo que no es del guion. */
export const LO_QUE_LLENA = {
  cuentas: 'ordenes',
  cajas: 'sesiones_caja',
  insumos: 'insumos',
  preparaciones: 'preparaciones',
  proveedores: 'proveedores',
  compras: 'compras',
  gastos: 'gastos',
  clientes: 'clientes',
  tarjetas: 'fidelidad_tarjetas',
  'reservas en línea': 'reservas_linea',
  'reservas de hoy': 'reservas_mesa',
} as const;
export type LoQueHay = Readonly<Record<keyof typeof LO_QUE_LLENA, number>>;

export async function loQueHay(tx: Transaccion, organizacionId: string): Promise<LoQueHay> {
  const cuentan = Object.entries(LO_QUE_LLENA).map(
    ([nombre, tabla]) =>
      sql`${sql.lit(nombre)}::text, (select count(*) from ${sql.table(tabla)} t where t.organizacion_id = ${organizacionId})`,
  );
  const { rows } = await sql<{ hay: LoQueHay }>`select jsonb_build_object(${sql.join(cuentan)}) as hay`.execute(tx);
  const [fila] = rows;
  if (fila === undefined) throw new Error('No se pudo contar lo que ya tiene el negocio.');
  return fila.hay;
}

/** Lo que el guion ya hizo: qué contestó cada paso terminado. */
export async function hechos(
  tx: Transaccion,
  organizacionId: string,
  prefijo: string,
): Promise<ReadonlyMap<string, unknown>> {
  const { rows } = await sql<{ clave: string; respuesta: unknown }>`
    select idempotency_key as clave, respuesta from comandos_ejecutados
     where organizacion_id = ${organizacionId} and starts_with(idempotency_key, ${prefijo}) and completado_en is not null
  `.execute(tx);
  return new Map(rows.map(({ clave, respuesta }) => [clave, respuesta]));
}

/** El aparato de ese nombre. Sin darse de alta: no sale en la lista de aparatos ni abre sesión. */
export async function aparatoLlamado(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  nombre: string,
): Promise<string> {
  const suyo = await tx
    .selectFrom('terminales')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('nombre', '=', nombre)
    .orderBy('created_at')
    .limit(1)
    .executeTakeFirst();
  if (suyo !== undefined) return suyo.id;
  const nuevo = await tx
    .insertInto('terminales')
    .values({ organizacion_id: organizacionId, sucursal_id: sucursalId, nombre })
    .returning('id')
    .executeTakeFirstOrThrow();
  return nuevo.id;
}

export interface MesaDelSalon {
  readonly id: string;
  readonly numero: number;
  readonly capacidad: number;
  readonly zona: string | null;
  /** De quién es siempre. */
  readonly deFijoId: string | null;
}

export async function mesasDelSalon(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
): Promise<readonly MesaDelSalon[]> {
  const { rows } = await sql<MesaDelSalon>`
    select m.id, m.numero, m.capacidad, z.nombre as zona, m.empleado_asignado_id as "deFijoId"
      from mesas m left join zonas z on z.id = m.zona_id
     where m.organizacion_id = ${organizacionId} and m.sucursal_id = ${sucursalId} and m.activa
     order by m.numero, m.id
  `.execute(tx);
  return rows;
}

export interface DelEquipo {
  readonly empleoId: string;
  readonly identidadId: string;
  readonly nombre: string;
  readonly rol: Rol;
}

/** Quienes trabajan hoy en la sucursal, por nombre: así a todos les tocan siempre las mismas cuentas. */
export async function equipo(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  ahora: Date,
): Promise<readonly DelEquipo[]> {
  const { rows } = await sql<DelEquipo>`
    select e.id as "empleoId", i.id as "identidadId", p.nombre, e.rol
      from empleos e
      join identidades i on i.persona_id = e.persona_id and i.activa
      join personas p on p.id = e.persona_id
      join organizaciones o on o.id = e.organizacion_id
     where e.organizacion_id = ${organizacionId} and e.activo and (e.sucursal_id is null or e.sucursal_id = ${sucursalId})
       and (e.vigente_hasta is null or e.vigente_hasta >= (${ahora}::timestamptz at time zone o.zona_horaria)::date)
     order by p.nombre, e.id
  `.execute(tx);
  return rows;
}

export interface EnLaCarta {
  readonly id: string;
  readonly nombre: string;
  /** La de su receta. */
  readonly version: number;
}

/** Todo lo que se vende. */
export async function loQueSeVende(tx: Transaccion, organizacionId: string): Promise<readonly EnLaCarta[]> {
  return tx
    .selectFrom('productos')
    .select(['id', 'nombre', 'receta_version as version'])
    .where('organizacion_id', '=', organizacionId)
    .where('activo', '=', true)
    .where('destino', '=', 'venta')
    .orderBy('nombre')
    .execute();
}

/** De estas cuentas, las que ya están escritas. */
export async function yaEscritas(
  tx: Transaccion,
  organizacionId: string,
  cuentaIds: readonly string[],
): Promise<ReadonlySet<string>> {
  if (cuentaIds.length === 0) return new Set();
  const filas = await tx
    .selectFrom('ordenes')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...cuentaIds])
    .execute();
  return new Set(filas.map(({ id }) => id));
}

/** De esos clientes, los que siguen en la lista. Mientras dure esto, nadie los borra ni los une a otro. */
export async function clientesQueSiguen(
  tx: Transaccion,
  organizacionId: string,
  clienteIds: readonly string[],
): Promise<ReadonlySet<string>> {
  if (clienteIds.length === 0) return new Set();
  const filas = await tx
    .selectFrom('clientes')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...clienteIds])
    .where('activo', '=', true)
    .orderBy('id')
    .forShare()
    .execute();
  return new Set(filas.map(({ id }) => id));
}

/** De esos insumos, los que se unieron a otro, y en cuál quedaron. */
export async function insumosUnidos(
  tx: Transaccion,
  organizacionId: string,
  insumoIds: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  const { rows } = await sql<{ era: string; id: string }>`
    with recursive va as (
      select i.id as era, i.id, i.unido_a from insumos i
       where i.organizacion_id = ${organizacionId} and i.id = any(${insumoIds as string[]}::uuid[]) and i.unido_a is not null
      union
      select va.era, i.id, i.unido_a from va join insumos i on i.id = va.unido_a
    )
    select era, id from va where unido_a is null
  `.execute(tx);
  return new Map(rows.map(({ era, id }) => [era, id]));
}

/** Cuánto hay de esos insumos en un almacén. Los que no llevan cuenta no vienen. */
export async function cuantoHay(
  tx: Transaccion,
  almacenId: string,
  insumoIds: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  const { rows } = await sql<{ id: string; hay: number }>`
    select e.insumo_id as id, e.cantidad::float8 as hay
      from existencias e join insumos i on i.id = e.insumo_id and i.lleva_cuenta
     where e.almacen_id = ${almacenId} and e.insumo_id = any(${insumoIds as string[]}::uuid[])
  `.execute(tx);
  return new Map(rows.map(({ id, hay }) => [id, hay]));
}

export interface Anotado {
  readonly identidadId: string | null;
  readonly terminalId: string | null;
  readonly accion: string;
  readonly entidad: string;
  readonly entidadId: string | null;
  readonly correlationId: string;
  readonly payload: unknown;
  readonly en: Date;
}

/** Renglones de Registros con la hora en que pasó cada cosa, y no la de cuando se escribió. */
export async function anotar(
  tx: Transaccion,
  organizacionId: string,
  anotados: readonly Anotado[],
): Promise<void> {
  if (anotados.length === 0) return;
  await sql`
    insert into auditoria (organizacion_id, identidad_id, terminal_id, accion, entidad, entidad_id, payload, correlation_id, created_at)
    select ${organizacionId}, x."identidadId", x."terminalId", x.accion, x.entidad, x."entidadId", x.payload, x."correlationId", x.en
      from jsonb_to_recordset(${JSON.stringify(anotados)}::jsonb)
           as x ("identidadId" uuid, "terminalId" uuid, accion text, entidad text, "entidadId" uuid, payload jsonb, "correlationId" uuid, en timestamptz)
  `.execute(tx);
}
