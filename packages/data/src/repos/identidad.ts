import { PAQUETE_RESTAURANTE } from '@morphiqpos/contracts';
import { sql, type Kysely, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Esquema } from '../esquema.ts';
import { empleoVigente } from './sesion.ts';

/** De quién es un PIN y desde qué aparato se escribe. */

/** El id del restaurante con ese `slug`, o `null` si no existe o está de baja. */
export async function negocioPorSlug(db: Kysely<Esquema>, slug: string): Promise<string | null> {
  const fila = await db
    .selectFrom('organizaciones')
    .select('id')
    .where('slug', '=', slug)
    .where('activa', '=', true)
    .where('paquete', '=', PAQUETE_RESTAURANTE)
    .executeTakeFirst();
  return fila?.id ?? null;
}

export interface DuenoDelPin {
  readonly pinHash: string;
  /** Lo pone el motor viejo cuando alguien falla muchas veces contra esa persona. */
  readonly bloqueadaHasta: Date | null;
  readonly identidadId: string;
  readonly empleoId: string;
  readonly rol: string;
  /** La de su empleo; si no tiene, la única del negocio. Nula si hay varias. */
  readonly sucursalId: string | null;
  readonly nombre: string;
  readonly negocio: string;
}

/**
 * La persona que tiene ese PIN en ese negocio, si sigue trabajando ahí. La huella sólo la encuentra: quien
 * llama todavía tiene que comparar el PIN con `pinHash`.
 */
export async function duenoDelPin(
  db: Kysely<Esquema>,
  organizacionId: string,
  huella: string,
  ahora: Date,
): Promise<DuenoDelPin | null> {
  return laPersonaCon(
    db,
    sql`c.identidad_id = i.id and c.huella = ${huella} and c.huella_de = c.pin_hash and o.id = ${organizacionId}`,
    ahora,
  );
}

/** Una credencial (`c`) y la persona (`i`, `o`) que entra con ella, si sigue trabajando ahí. */
export async function laPersonaCon(db: Kysely<Esquema>, cual: RawBuilder<unknown>, ahora: Date): Promise<DuenoDelPin | null> {
  const { rows } = await sql<DuenoDelPin>`
    select c.pin_hash as "pinHash", c.bloqueada_hasta as "bloqueadaHasta",
           i.id as "identidadId", e.id as "empleoId", e.rol, p.nombre, o.nombre as negocio,
           coalesce(e.sucursal_id, (
             select (array_agg(s.id))[1] from sucursales s
              where s.organizacion_id = o.id and s.activa having count(*) = 1
           )) as "sucursalId"
      from credenciales_pin c
      cross join identidades i
      join personas p on p.id = i.persona_id
      join empleos e on e.persona_id = p.id and e.organizacion_id = p.organizacion_id
      join organizaciones o on o.id = e.organizacion_id
     where ${cual}
       and ${empleoVigente(ahora)}
  `.execute(db);
  return rows[0] ?? null;
}

export interface PinNuevo {
  readonly identidadId: string;
  readonly pinHash: string;
  readonly huella: string;
  /** La copia que la dueña puede ver. Nula: no se guarda, y se borra la de antes, que ya no sería la suya. */
  readonly cifrado: string | null;
  readonly ahora: Date;
}

/** Guarda el PIN de una persona. Si otra del negocio ya lo tiene, Postgres no deja (`esPinRepetido`). */
export async function guardarPin(tx: Transaccion, datos: PinNuevo): Promise<void> {
  const valores = {
    pin_hash: datos.pinHash,
    huella: datos.huella,
    huella_de: datos.pinHash,
    pin_cifrado: datos.cifrado,
    intentos_fallidos: 0,
    bloqueada_hasta: null,
    rotada_en: datos.ahora,
  };
  await tx
    .insertInto('credenciales_pin')
    .values({ identidad_id: datos.identidadId, ...valores })
    .onConflict((choque) => choque.column('identidad_id').doUpdateSet(valores))
    .execute();
}

export function esPinRepetido(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'constraint' in error &&
    error.constraint === 'credenciales_pin_huella_unica'
  );
}

export interface Aparato {
  readonly terminalId: string;
  readonly sucursalId: string;
}

/** El aparato que trae esa cookie, si es de este negocio y sigue activo. */
export async function aparatoConocido(
  db: Kysely<Esquema>,
  organizacionId: string,
  tokenHash: string,
): Promise<Aparato | null> {
  const fila = await db
    .selectFrom('terminales')
    .select(['id as terminalId', 'sucursal_id as sucursalId'])
    .where('organizacion_id', '=', organizacionId)
    .where('device_token_hash', '=', tokenHash)
    .where('activa', '=', true)
    .where('enrolada_en', 'is not', null)
    .executeTakeFirst();
  return fila ?? null;
}

export interface SucursalDelNegocio {
  readonly id: string;
  readonly nombre: string;
}

/** Las sucursales abiertas de un negocio, la más vieja primero. */
export async function sucursalesDe(
  db: Kysely<Esquema>,
  organizacionId: string,
): Promise<readonly SucursalDelNegocio[]> {
  return db
    .selectFrom('sucursales')
    .select(['id', 'nombre'])
    .where('organizacion_id', '=', organizacionId)
    .where('activa', '=', true)
    .orderBy('created_at')
    .orderBy('id')
    .execute();
}

const NOMBRES_QUE_PRUEBA = 20;

/** Da de alta un aparato con el siguiente nombre libre: «Aparato 3». */
export async function crearAparato(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly tokenHash: string;
    readonly ahora: Date;
  },
): Promise<string> {
  const { cuantos } = await tx
    .selectFrom('terminales')
    .select((eb) => eb.fn.countAll<bigint>().as('cuantos'))
    .where('sucursal_id', '=', datos.sucursalId)
    .executeTakeFirstOrThrow();

  for (let siguiente = 1; siguiente <= NOMBRES_QUE_PRUEBA; siguiente += 1) {
    // Dos aparatos que entran a la vez proponen el mismo nombre: el segundo toma el que sigue.
    const fila = await tx
      .insertInto('terminales')
      .values({
        organizacion_id: datos.organizacionId,
        sucursal_id: datos.sucursalId,
        nombre: `Aparato ${String(Number(cuantos) + siguiente)}`,
        device_token_hash: datos.tokenHash,
        enrolada_en: datos.ahora,
        ultima_actividad: datos.ahora,
      })
      .onConflict((choque) => choque.doNothing())
      .returning('id')
      .executeTakeFirst();
    if (fila !== undefined) return fila.id;
  }
  throw new Error('No se encontró un nombre libre para el aparato.');
}

/**
 * Se está usando. Si además alguien entró, cambia su versión: a quien lo estaba viendo desde otro lado, y quiere cerrarle la
 * sesión, se le dice que ya es de otra persona.
 */
export async function tocarAparato(tx: Transaccion, terminalId: string, ahora: Date, entraron = false): Promise<void> {
  await tx
    .updateTable('terminales')
    .set((eb) => ({ ultima_actividad: ahora, ...(entraron && { version: eb('version', '+', 1) }) }))
    .where('id', '=', terminalId)
    .execute();
}
