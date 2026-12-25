import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Lo que el envoltorio de acciones necesita de la base: el negocio, la clave de no repetir y el rastro. */

export interface PerfilDelNegocio {
  /** `organizaciones.paquete`: dice si es un restaurante. */
  readonly paquete: string;
  /** Sólo las excepciones: los módulos que el negocio tocó. */
  readonly perillas: readonly { readonly modulo: string; readonly activo: boolean }[];
}

/** El perfil de un negocio activo, o `null`. Quien llama trata el `null` como «no puede». */
export async function leerPerfil(
  tx: Transaccion,
  organizacionId: string,
): Promise<PerfilDelNegocio | null> {
  const negocio = await tx
    .selectFrom('organizaciones')
    .select('paquete')
    .where('id', '=', organizacionId)
    .where('activa', '=', true)
    .executeTakeFirst();
  if (negocio === undefined) return null;

  const perillas = await tx
    .selectFrom('organizacion_modulos')
    .select(['modulo', 'activo'])
    .where('organizacion_id', '=', organizacionId)
    .execute();
  return { paquete: negocio.paquete, perillas };
}

export interface DatosReclamacion {
  readonly organizacionId: string;
  readonly comando: string;
  readonly idempotencyKey: string;
  readonly huellaEntrada: string;
  readonly identidadId: string;
  readonly correlationId: string;
}

/** Postgres dejó de esperar un candado. */
const ESPERA_AGOTADA = '55P03';
/** Para apartar una clave que no se va a usar: la base pide que la huella mida 64. */
const SIN_HUELLA = '0'.repeat(64);

/**
 * Aparta la clave dentro de la transacción de la acción.
 *
 * Si otra transacción la tiene y no termina, espera tres segundos y no para siempre: una petición
 * atorada no puede congelar la caja. Usa `on conflict do nothing` porque un error aquí abortaría la
 * transacción y ya no se podría leer la respuesta guardada.
 */
export async function reclamarClave(
  tx: Transaccion,
  datos: DatosReclamacion,
): Promise<'reclamada' | 'duplicada' | 'ocupada'> {
  await sql`set local lock_timeout = '3s'`.execute(tx);
  try {
    const fila = await tx
      .insertInto('comandos_ejecutados')
      .values({
        organizacion_id: datos.organizacionId,
        comando: datos.comando,
        idempotency_key: datos.idempotencyKey,
        huella_entrada: datos.huellaEntrada,
        identidad_id: datos.identidadId,
        correlation_id: datos.correlationId,
      })
      .onConflict((choque) =>
        choque.columns(['organizacion_id', 'comando', 'idempotency_key']).doNothing(),
      )
      .returning('id')
      .executeTakeFirst();
    return fila === undefined ? 'duplicada' : 'reclamada';
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      if (error.code === ESPERA_AGOTADA) return 'ocupada';
    }
    throw error;
  }
}

/**
 * Cómo va una clave, sin apartarla: la aparta un instante y se arrepiente. Es la única forma de esperar a la que
 * todavía no termina: mientras no confirma, su fila no se ve.
 *
 *   · `libre`: nada quedó guardado con ella.
 *   · `terminada`: esa persona ya lo hizo.
 *   · `ajena`: es de alguien más.
 *   · `ocupada`: sigue en curso.
 */
export async function preguntarPorLaClave(
  tx: Transaccion,
  datos: Omit<DatosReclamacion, 'huellaEntrada'>,
): Promise<'libre' | 'terminada' | 'ajena' | 'ocupada'> {
  await sql`savepoint pregunta`.execute(tx);
  const como = await reclamarClave(tx, { ...datos, huellaEntrada: SIN_HUELLA });
  await sql`rollback to savepoint pregunta`.execute(tx);
  if (como !== 'duplicada') return como === 'reclamada' ? 'libre' : 'ocupada';
  const fila = await tx
    .selectFrom('comandos_ejecutados')
    .select('identidad_id')
    .where('organizacion_id', '=', datos.organizacionId)
    .where('comando', '=', datos.comando)
    .where('idempotency_key', '=', datos.idempotencyKey)
    .executeTakeFirst();
  return fila?.identidad_id === datos.identidadId ? 'terminada' : 'ajena';
}

export interface EjecucionGuardada {
  readonly huellaEntrada: string;
  readonly respuesta: unknown;
}

/** La respuesta de una acción ya terminada con esa clave, o `null`. */
export async function leerEjecucion(
  tx: Transaccion,
  organizacionId: string,
  comando: string,
  idempotencyKey: string,
): Promise<EjecucionGuardada | null> {
  const fila = await tx
    .selectFrom('comandos_ejecutados')
    .select(['huella_entrada as huellaEntrada', 'respuesta'])
    .where('organizacion_id', '=', organizacionId)
    .where('comando', '=', comando)
    .where('idempotency_key', '=', idempotencyKey)
    .where('completado_en', 'is not', null)
    .executeTakeFirst();
  return fila ?? null;
}

export interface DatosDeCierre {
  readonly organizacionId: string;
  readonly comando: string;
  readonly idempotencyKey: string;
  readonly respuesta: unknown;
  readonly ahora: Date;
}

/** Guarda la respuesta en la clave apartada, antes de confirmar. */
export async function completarEjecucion(tx: Transaccion, datos: DatosDeCierre): Promise<void> {
  await tx
    .updateTable('comandos_ejecutados')
    .set({ respuesta: JSON.stringify(datos.respuesta ?? null), completado_en: datos.ahora })
    .where('organizacion_id', '=', datos.organizacionId)
    .where('comando', '=', datos.comando)
    .where('idempotency_key', '=', datos.idempotencyKey)
    .execute();
}

export async function registrarReintento(
  tx: Transaccion,
  organizacionId: string,
  comando: string,
  idempotencyKey: string,
): Promise<void> {
  await tx
    .updateTable('comandos_ejecutados')
    .set((eb) => ({ reintentos: eb('reintentos', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('comando', '=', comando)
    .where('idempotency_key', '=', idempotencyKey)
    .execute();
}

export interface FilaAuditoria {
  readonly organizacionId: string;
  readonly identidadId: string | null;
  readonly terminalId: string | null;
  readonly accion: string;
  readonly entidad: string;
  readonly entidadId: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly correlationId: string;
}

export async function escribirAuditoria(tx: Transaccion, fila: FilaAuditoria): Promise<void> {
  await tx
    .insertInto('auditoria')
    .values({
      organizacion_id: fila.organizacionId,
      identidad_id: fila.identidadId,
      terminal_id: fila.terminalId,
      accion: fila.accion,
      entidad: fila.entidad,
      entidad_id: fila.entidadId,
      payload: JSON.stringify(fila.payload),
      correlation_id: fila.correlationId,
    })
    .execute();
}
