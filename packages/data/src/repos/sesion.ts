import { sql, type Kysely } from 'kysely';

import type { Esquema } from '../esquema.ts';

/** Las sesiones: quién entró, desde qué aparato y hasta cuándo. Quien manda es esta fila, no la cookie. */

export interface SesionGuardada {
  readonly expiraEn: Date;
  readonly revocadaEn: Date | null;
  /** La persona, su empleo y el negocio siguen activos hoy. */
  readonly vigente: boolean;
  readonly organizacionId: string;
  readonly identidadId: string;
  readonly empleoId: string;
  readonly rol: string;
  /** El aparato de la sesión, o nulo si no tiene o ya no está activo. */
  readonly terminalId: string | null;
  /** La del aparato; si no hay aparato, la del empleo. */
  readonly sucursalId: string | null;
  readonly persona: string;
  readonly negocio: string;
  readonly sucursal: string | null;
}

/**
 * El empleo sigue vigente, con la fecha del NEGOCIO: en México, a las seis de la tarde ya es mañana en
 * el servidor, y quien trabaja su último día se quedaría fuera a media jornada.
 */
export function empleoVigente(ahora: Date) {
  return sql<boolean>`(
    i.activa and e.activo and o.activa and (
      e.vigente_hasta is null
      or e.vigente_hasta >= (${ahora}::timestamptz at time zone o.zona_horaria)::date
    )
  )`;
}

/** Todo lo de una sesión en una sola consulta: se hace en cada petición. */
export async function leerSesion(
  db: Kysely<Esquema>,
  sid: string,
  terminalId: string | null,
  ahora: Date,
): Promise<SesionGuardada | null> {
  const { rows } = await sql<SesionGuardada>`
    select s.expira_en as "expiraEn", s.revocada_en as "revocadaEn",
           ${empleoVigente(ahora)} as vigente,
           e.organizacion_id as "organizacionId", i.id as "identidadId", e.id as "empleoId", e.rol,
           t.id as "terminalId", coalesce(t.sucursal_id, e.sucursal_id) as "sucursalId",
           p.nombre as persona, o.nombre as negocio, su.nombre as sucursal
      from sesiones s
      join empleos e on e.id = s.empleo_id and e.organizacion_id = s.organizacion_id
      join personas p on p.id = e.persona_id
      join identidades i on i.persona_id = p.id
      join organizaciones o on o.id = e.organizacion_id
      left join terminales t
        on t.id = ${terminalId}::uuid and t.organizacion_id = e.organizacion_id
       and t.activa and t.enrolada_en is not null
      left join sucursales su on su.id = coalesce(t.sucursal_id, e.sucursal_id)
     where s.sid = ${sid}
  `.execute(db);
  return rows[0] ?? null;
}

export interface NuevaSesion {
  readonly sid: string;
  readonly organizacionId: string;
  readonly empleoId: string;
  readonly creadaEn: Date;
  readonly expiraEn: Date;
}

export async function crearSesion(tx: Kysely<Esquema>, sesion: NuevaSesion): Promise<void> {
  await tx
    .insertInto('sesiones')
    .values({
      sid: sesion.sid,
      organizacion_id: sesion.organizacionId,
      empleo_id: sesion.empleoId,
      creada_en: sesion.creadaEn,
      expira_en: sesion.expiraEn,
    })
    .execute();
}

/** Corre el vencimiento. Sólo alarga, y no revive una vencida ni una cerrada. */
export async function renovarSesion(
  tx: Kysely<Esquema>,
  sid: string,
  expiraEn: Date,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('sesiones')
    .set({ expira_en: expiraEn })
    .where('sid', '=', sid)
    .where('revocada_en', 'is', null)
    .where('expira_en', '>', ahora)
    .where('expira_en', '<', expiraEn)
    .execute();
}

/** Aparta una sesión: lo que se haga con ella va de uno en uno. */
export async function apartarSesion(tx: Kysely<Esquema>, sid: string): Promise<void> {
  await tx.selectFrom('sesiones').select('sid').where('sid', '=', sid).forUpdate().execute();
}

/** Cierra una sesión. Cerrarla dos veces deja la hora de la primera. */
export async function revocarSesion(tx: Kysely<Esquema>, sid: string, ahora: Date): Promise<void> {
  await tx
    .updateTable('sesiones')
    .set({ revocada_en: sql<Date>`greatest(${ahora}::timestamptz, creada_en)` })
    .where('sid', '=', sid)
    .where('revocada_en', 'is', null)
    .execute();
}

export async function purgarSesiones(tx: Kysely<Esquema>, vencidasAntesDe: Date): Promise<void> {
  await tx.deleteFrom('sesiones').where('expira_en', '<', vencidasAntesDe).execute();
}
