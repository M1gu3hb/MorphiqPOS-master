import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { conPinAlla } from './pareja.ts';

/** Quién trabaja en el negocio. Una persona son tres filas: quién es, qué hace (`empleos`) y con qué entra (`identidades`). */

export interface Empleado {
  /** Su empleo. */
  readonly id: string;
  readonly personaId: string;
  /** Nula en alguien del motor viejo a quien nunca se le puso con qué entrar. */
  readonly identidadId: string | null;
  readonly nombre: string;
  readonly rol: string;
  readonly activo: boolean;
  /** Tiene un PIN con el que este motor lo deja entrar. */
  readonly conPin: boolean;
}

/**
 * Aparta a todo el equipo: quién entra, en qué puesto y con qué PIN se cambia de uno en uno. Así dos personas no se quitan el
 * puesto a la vez, y un PIN libre sigue libre cuando se guarda.
 *
 * No detiene la venta: una cuenta o un pago que mencione a alguien del equipo no espera este candado.
 */
export async function apartarEquipo(tx: Transaccion, organizacionId: string): Promise<readonly Empleado[]> {
  await sql`
    select id from empleos where organizacion_id = ${organizacionId} order by id for no key update
  `.execute(tx);
  const { rows } = await sql<Empleado>`
    select e.id, e.persona_id as "personaId", i.id as "identidadId", p.nombre, e.rol, e.activo,
           coalesce(c.huella_de = c.pin_hash, false) as "conPin"
      from empleos e
      join personas p on p.id = e.persona_id
      left join identidades i on i.persona_id = p.id
      left join credenciales_pin c on c.identidad_id = i.id
     where e.organizacion_id = ${organizacionId}
  `.execute(tx);
  return conElDeAlla(tx, organizacionId, rows);
}

/** En los dos negocios de la demostración cada quien entra con el mismo PIN, y está guardado en uno solo. */
async function conElDeAlla<P extends Empleado>(tx: Transaccion, organizacionId: string, todos: readonly P[]): Promise<readonly P[]> {
  const sinPin = todos.flatMap(({ conPin, identidadId }) => (conPin || identidadId === null ? [] : [identidadId]));
  const alla = await conPinAlla(tx, organizacionId, sinPin);
  if (alla.size === 0) return todos;
  return todos.map((uno) => (uno.identidadId !== null && alla.has(uno.identidadId) ? { ...uno, conPin: true } : uno));
}

export interface EnLaLista extends Empleado {
  readonly ultima: Date | null;
}

/**
 * Todos, los que están y los que ya no. Quien se añadió por error y se deshizo no sale: su empleo terminó el día que empezó.
 * Las sesiones se borran a los días de vencer; en la auditoría queda cuándo entró cada quien.
 */
export async function leerEquipo(tx: Transaccion, organizacionId: string): Promise<readonly EnLaLista[]> {
  const { rows } = await sql<EnLaLista>`
    with entradas as (
      select a.identidad_id, max(a.created_at) as cuando from auditoria a
       where a.organizacion_id = ${organizacionId} and a.accion = 'sesion.entrar' group by 1
    )
    select e.id, e.persona_id as "personaId", i.id as "identidadId", p.nombre, e.rol, e.activo,
           coalesce(c.huella_de = c.pin_hash, false) as "conPin",
           greatest(n.cuando, (select max(s.creada_en) from sesiones s
                                where s.organizacion_id = e.organizacion_id and s.empleo_id = e.id)) as ultima
      from empleos e
      join personas p on p.id = e.persona_id
      left join identidades i on i.persona_id = p.id
      left join credenciales_pin c on c.identidad_id = i.id
      left join entradas n on n.identidad_id = i.id
     where e.organizacion_id = ${organizacionId}
       and (e.activo or e.vigente_hasta is distinct from e.vigente_desde)
     order by p.nombre, e.id
  `.execute(tx);
  return conElDeAlla(tx, organizacionId, rows);
}

export async function crear(
  tx: Transaccion,
  organizacionId: string,
  datos: { readonly nombre: string; readonly rol: string; readonly sucursalId: string | null },
): Promise<{ readonly id: string; readonly identidadId: string }> {
  const persona = await tx
    .insertInto('personas')
    .values({ organizacion_id: organizacionId, nombre: datos.nombre })
    .returning('id')
    .executeTakeFirstOrThrow();
  const empleo = await tx
    .insertInto('empleos')
    .values({
      organizacion_id: organizacionId,
      persona_id: persona.id,
      sucursal_id: datos.sucursalId,
      rol: datos.rol,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return { id: empleo.id, identidadId: await crearIdentidad(tx, persona.id) };
}

/** Con qué entra. */
export async function crearIdentidad(tx: Transaccion, personaId: string): Promise<string> {
  const { id } = await tx
    .insertInto('identidades')
    .values({ persona_id: personaId })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export async function ponerNombre(tx: Transaccion, organizacionId: string, personaId: string, nombre: string): Promise<void> {
  await tx
    .updateTable('personas')
    .set({ nombre, apellidos: null })
    .where('id', '=', personaId)
    .where('organizacion_id', '=', organizacionId)
    .execute();
}

/** Le cambia el puesto, o lo da de baja o de alta. `nuncaEmpezo`: se añadió por error. */
export async function cambiarEmpleo(
  tx: Transaccion,
  organizacionId: string,
  id: string,
  cambio: { readonly rol?: string; readonly activo?: boolean; readonly nuncaEmpezo?: boolean },
): Promise<void> {
  await tx
    .updateTable('empleos')
    .set({
      ...(cambio.rol !== undefined && { rol: cambio.rol }),
      ...(cambio.activo !== undefined && { activo: cambio.activo }),
      // Quien regresa ya no tiene fecha en que se iba.
      ...(cambio.activo === true && { vigente_hasta: null }),
      ...(cambio.nuncaEmpezo === true && { vigente_hasta: sql<string>`vigente_desde` }),
    })
    .where('id', '=', id)
    .where('organizacion_id', '=', organizacionId)
    .execute();
}

/** El nombre de la caja que tiene abierta, si tiene una. */
export async function cajaAbiertaDe(tx: Transaccion, organizacionId: string, id: string): Promise<string | null> {
  const fila = await tx
    .selectFrom('sesiones_caja as c')
    .innerJoin('terminales as t', 't.id', 'c.terminal_id')
    .select('t.nombre')
    .where('c.organizacion_id', '=', organizacionId)
    .where('c.empleado_abre_id', '=', id)
    .where('c.cerrada_en', 'is', null)
    .orderBy('c.abierta_en')
    .limit(1)
    .executeTakeFirst();
  return fila?.nombre ?? null;
}

/** Sus mesas quedan sin nadie, para que las tome cualquiera. La cuenta no cambia: la propina de lo que atendió sigue siendo suya. */
export async function soltarSusMesas(tx: Transaccion, organizacionId: string, id: string): Promise<readonly string[]> {
  const mesas = await tx
    .updateTable('mesas')
    .set({ empleado_atiende_id: null })
    .where('organizacion_id', '=', organizacionId)
    .where('empleado_atiende_id', '=', id)
    .returning('id')
    .execute();
  return mesas.map((mesa) => mesa.id);
}

/** Le regresa las que nadie ha tomado y siguen con la misma gente. */
export async function regresarSusMesas(
  tx: Transaccion,
  organizacionId: string,
  id: string,
  mesas: readonly string[],
): Promise<void> {
  await sql`
    update mesas m set empleado_atiende_id = ${id}::uuid
     where m.organizacion_id = ${organizacionId} and m.id::text = any(${mesas}::text[])
       and m.empleado_atiende_id is null and m.ocupada_desde is not null
       and exists (select from ordenes o where o.empleado_atiende_id = ${id}::uuid
                      and o.id = coalesce(m.orden_activa_id,
                                          (select p.orden_activa_id from mesas p where p.id = m.unida_a_mesa_id)))
  `.execute(tx);
}

/** De estas huellas, las que ya son de alguien del negocio, esté o no. */
export async function huellasOcupadas(tx: Transaccion, huellas: readonly string[]): Promise<ReadonlySet<string>> {
  const filas = await tx
    .selectFrom('credenciales_pin')
    .select('huella')
    .where('huella', 'in', [...huellas])
    .whereRef('huella_de', '=', 'pin_hash')
    .execute();
  return new Set(filas.flatMap(({ huella }) => huella ?? []));
}

/** Si alguno de esos PIN es de alguien más. El suyo se le puede volver a poner. */
export async function esDeOtro(tx: Transaccion, huellas: readonly string[], identidades: readonly string[]): Promise<boolean> {
  const fila = await tx
    .selectFrom('credenciales_pin')
    .select('identidad_id')
    .where('huella', 'in', [...huellas])
    .whereRef('huella_de', '=', 'pin_hash')
    .where('identidad_id', 'not in', [...identidades])
    .executeTakeFirst();
  return fila !== undefined;
}

/** Si ya entró alguna vez hace poco: sus sesiones se guardan unos días. */
export async function yaEntro(tx: Transaccion, organizacionId: string, id: string): Promise<boolean> {
  const fila = await tx
    .selectFrom('sesiones')
    .select('sid')
    .where('organizacion_id', '=', organizacionId)
    .where('empleo_id', '=', id)
    .limit(1)
    .executeTakeFirst();
  return fila !== undefined;
}

/** Nula: tiene un PIN, y no se guardó copia. Sin nada: no tiene. */
export async function copiaDelPin(tx: Transaccion, identidadId: string): Promise<string | null | undefined> {
  const fila = await tx
    .selectFrom('credenciales_pin')
    .select('pin_cifrado')
    .where('identidad_id', '=', identidadId)
    .executeTakeFirst();
  return fila?.pin_cifrado;
}

export interface CambioAnotado {
  readonly id: string;
  readonly accion: string;
  /** De quién fue el cambio. */
  readonly personaId: string;
  readonly identidadId: string | null;
  readonly payload: unknown;
}

/** Lo último que se le cambió al equipo desde esa hora. */
export async function ultimoCambio(
  tx: Transaccion,
  organizacionId: string,
  acciones: readonly string[],
  desde: Date,
): Promise<CambioAnotado | null> {
  const { rows } = await sql<CambioAnotado>`
    select a.id::text, a.accion, a.entidad_id::text as "personaId", a.identidad_id as "identidadId", a.payload from auditoria a
     where a.organizacion_id = ${organizacionId} and a.accion = any(${acciones}::text[]) and a.created_at >= ${desde}
       and a.payload ->> 'resultado' = 'ok' and a.entidad_id is not null
     order by a.id desc limit 1
  `.execute(tx);
  return rows[0] ?? null;
}
