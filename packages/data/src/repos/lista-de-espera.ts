import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Quien espera mesa en la puerta. El teléfono y la espera estimada de la tabla no se usan. */

export interface EnEspera {
  readonly id: string;
  readonly nombre: string;
  readonly personas: number;
  readonly llego: Date;
  readonly estado: 'esperando' | 'avisado' | 'sentado' | 'abandono';
}
export interface GrupoApartado extends EnEspera {
  /** Se sentó y esa cuenta sigue o ya se cobró: no se levantó sin consumir. */
  readonly enMesa: boolean;
  /** La que se les abrió al sentarlos. */
  readonly cuentaId: string | null;
}

/** Un día de trabajo del negocio. */
export interface DiaDeEspera {
  readonly hoy: string;
  readonly horaCambio: string;
  readonly zona: string;
}

const deHoy = ({ hoy, horaCambio, zona }: DiaDeEspera) =>
  sql<Date>`((${hoy}::date + ${horaCambio}::time) at time zone ${zona})`;

/** Los de hoy, por orden de llegada. A quien nadie quitó anoche ya no se le espera. */
export async function leerEspera(
  tx: Transaccion,
  donde: { readonly organizacionId: string; readonly sucursalId: string },
  dia: DiaDeEspera,
): Promise<readonly EnEspera[]> {
  const { rows } = await sql<EnEspera>`
    select id, nombre, personas, creada_en as llego, estado
      from lista_espera
     where organizacion_id = ${donde.organizacionId} and sucursal_id = ${donde.sucursalId}
       and estado in ('esperando', 'avisado') and creada_en >= ${deHoy(dia)}
     order by creada_en, id
  `.execute(tx);
  return rows;
}

/** Uno de los de hoy en esa sucursal, apartado hasta que esto termine. */
export async function apartarGrupo(
  tx: Transaccion,
  donde: { readonly organizacionId: string; readonly sucursalId: string },
  dia: DiaDeEspera,
  id: string,
): Promise<GrupoApartado | null> {
  const { rows } = await sql<GrupoApartado>`
    select e.id, e.nombre, e.personas, e.creada_en as llego, e.estado, e.orden_id as "cuentaId",
           e.estado = 'sentado' and not exists (
             select 1 from ordenes o where o.id = e.orden_id and o.estado = 'cancelada') as "enMesa"
      from lista_espera e
     where e.organizacion_id = ${donde.organizacionId} and e.sucursal_id = ${donde.sucursalId}
       and e.id = ${id} and e.creada_en >= ${deHoy(dia)}
       for update of e
  `.execute(tx);
  return rows[0] ?? null;
}

/** La cuenta que se les abrió al sentarlos, sin apartar nada: la cuenta se aparta antes que el grupo. */
export async function cuentaDelGrupo(tx: Transaccion, organizacionId: string, id: string): Promise<string | null> {
  const fila = await tx
    .selectFrom('lista_espera')
    .select('orden_id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .executeTakeFirst();
  return fila?.orden_id ?? null;
}

export async function anotar(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly nombre: string;
    readonly personas: number;
    readonly empleadoId: string;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('lista_espera')
    .values({
      organizacion_id: datos.organizacionId,
      sucursal_id: datos.sucursalId,
      nombre: datos.nombre,
      personas: datos.personas,
      empleado_id: datos.empleadoId,
      creada_en: datos.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export async function sentar(
  tx: Transaccion,
  organizacionId: string,
  id: string,
  en: { readonly mesaId: string; readonly cuentaId: string; readonly ahora: Date },
): Promise<void> {
  await tx
    .updateTable('lista_espera')
    .set({ estado: 'sentado', mesa_id: en.mesaId, orden_id: en.cuentaId, sentada_en: en.ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .execute();
}

/** Se fueron, o regresaron: conservan su hora de llegada. */
export async function cambiarEspera(
  tx: Transaccion,
  organizacionId: string,
  id: string,
  espera: boolean,
): Promise<void> {
  await tx
    .updateTable('lista_espera')
    .set({
      estado: espera ? sql`case when avisada_en is null then 'esperando' else 'avisado' end` : 'abandono',
      mesa_id: null,
      orden_id: null,
      sentada_en: null,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .execute();
}
