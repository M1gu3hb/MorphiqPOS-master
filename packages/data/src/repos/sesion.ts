import { sql, type Kysely } from 'kysely';

import type { Esquema } from '../esquema.ts';
import { hayDemostracion } from './hay-demostracion.ts';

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
  /** El que tiene anotado. Nulo en las que se abrieron antes de la 553: sólo lo sabe su cookie. */
  readonly aparatoAnotado: string | null;
  /** Cuándo se anotó por última vez que ese aparato se usó. */
  readonly aparatoVistoEn: Date | null;
  /** La del aparato; si no hay aparato, la del empleo. */
  readonly sucursalId: string | null;
  readonly persona: string;
  readonly negocio: string;
  readonly sucursal: string | null;
  /** Verdadero en la que se mueve sola, falso en su pareja y nulo en un negocio de verdad. */
  readonly demostracionViva: boolean | null;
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
  const conMarca = await hayDemostracion(db);
  const { rows } = await sql<SesionGuardada>`
    select s.expira_en as "expiraEn", s.revocada_en as "revocadaEn",
           ${empleoVigente(ahora)} as vigente,
           e.organizacion_id as "organizacionId", i.id as "identidadId", e.id as "empleoId", e.rol,
           t.id as "terminalId", s.terminal_id as "aparatoAnotado", t.ultima_actividad as "aparatoVistoEn", coalesce(t.sucursal_id, e.sucursal_id) as "sucursalId",
           p.nombre as persona, o.nombre as negocio, su.nombre as sucursal,
           ${conMarca ? sql`d.es_viva` : sql`null::boolean`} as "demostracionViva"
      from sesiones s
      join empleos e on e.id = s.empleo_id and e.organizacion_id = s.organizacion_id
      join personas p on p.id = e.persona_id
      join identidades i on i.persona_id = p.id
      join organizaciones o on o.id = e.organizacion_id
      left join terminales t
        on t.id = ${terminalId}::uuid and t.organizacion_id = e.organizacion_id
       and t.activa and t.enrolada_en is not null
      left join sucursales su on su.id = coalesce(t.sucursal_id, e.sucursal_id)
      ${conMarca ? sql`left join demostracion d on d.organizacion_id = e.organizacion_id` : sql``}
     where s.sid = ${sid}
  `.execute(db);
  return rows[0] ?? null;
}

export interface NuevaSesion {
  readonly sid: string;
  readonly organizacionId: string;
  readonly empleoId: string;
  readonly terminalId: string | null;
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
      terminal_id: sesion.terminalId,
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

/**
 * La misma persona sigue con otra sesión en otro negocio: la de antes se cierra y la nueva vence cuando ésa iba a vencer. Si la
 * de antes ya no está abierta, no abre nada.
 */
export async function relevarSesion(
  tx: Kysely<Esquema>,
  datos: Omit<NuevaSesion, 'sid' | 'creadaEn' | 'expiraEn'> & { readonly sid: string; readonly siguiente: string; readonly ahora: Date },
): Promise<void> {
  await sql`
    insert into sesiones (sid, organizacion_id, empleo_id, terminal_id, creada_en, expira_en)
    select ${datos.siguiente}, ${datos.organizacionId}, ${datos.empleoId}, ${datos.terminalId}, s.creada_en, s.expira_en
      from sesiones s where s.sid = ${datos.sid} and s.revocada_en is null
  `.execute(tx);
  await revocarSesion(tx, datos.sid, datos.ahora);
}

export interface DuenoDeLaSesion {
  readonly empleoId: string;
  readonly identidadId: string;
  readonly terminalId: string | null;
}

/** De quién es una sesión, sin decir si todavía sirve. */
export async function deQuienEs(db: Kysely<Esquema>, sid: string): Promise<DuenoDeLaSesion | null> {
  const fila = await db
    .selectFrom('sesiones as s')
    .innerJoin('empleos as e', 'e.id', 's.empleo_id')
    .innerJoin('identidades as i', 'i.persona_id', 'e.persona_id')
    .select(['s.empleo_id as empleoId', 'i.id as identidadId', 's.terminal_id as terminalId'])
    .where('s.sid', '=', sid)
    .executeTakeFirst();
  return fila ?? null;
}

/** Con qué aparato está abierta, cuando se supo después de entrar. */
export async function ponerAparato(tx: Kysely<Esquema>, sid: string, terminalId: string): Promise<void> {
  await tx.updateTable('sesiones').set({ terminal_id: terminalId }).where('sid', '=', sid).execute();
}

/**
 * Cierra las que estén abiertas en un aparato: en su siguiente petición vuelve a la entrada. También las que no dicen en cuál
 * se abrieron, porque puede ser ése: quien siga trabajando con una de ésas ya la tiene anotada, o escribe su PIN otra vez.
 */
export async function revocarLasDelAparato(
  tx: Kysely<Esquema>,
  organizacionId: string,
  terminalId: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('sesiones')
    .set({ revocada_en: sql<Date>`greatest(${ahora}::timestamptz, creada_en)` })
    .where('organizacion_id', '=', organizacionId)
    .where((fila) => fila.or([fila('terminal_id', '=', terminalId), fila('terminal_id', 'is', null)]))
    .where('revocada_en', 'is', null)
    .execute();
}

/** Cierra todas las de una persona, o todas `menos` una: lo que tenga abierto deja de servir en su siguiente toque. */
export async function revocarLasDe(
  tx: Kysely<Esquema>,
  organizacionId: string,
  empleoId: string,
  ahora: Date,
  menos: string | null = null,
): Promise<void> {
  await tx
    .updateTable('sesiones')
    .set({ revocada_en: sql<Date>`greatest(${ahora}::timestamptz, creada_en)` })
    .where('organizacion_id', '=', organizacionId)
    .where('empleo_id', '=', empleoId)
    .where('revocada_en', 'is', null)
    .$if(menos !== null, (todas) => todas.where('sid', '<>', menos))
    .execute();
}

export async function purgarSesiones(tx: Kysely<Esquema>, vencidasAntesDe: Date): Promise<void> {
  await tx.deleteFrom('sesiones').where('expira_en', '<', vencidasAntesDe).execute();
}
