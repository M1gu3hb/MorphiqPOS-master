import type { AjustesDeReservas, EstadoDeReserva, PideDeReserva, PreguntaDeReserva } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { PAGOS_DE_LA_RESERVA, type PagoGuardado } from './reservas-pagos.ts';

/** Reservar en línea. Las que apunta el equipo están en `reservas.ts`. */

export interface DondeSeReserva {
  readonly organizacionId: string;
  readonly sucursalId: string;
}

// ── Cómo trabaja la sucursal ────────────────────────────────────────────────

export interface AjustesGuardados {
  readonly estado: 'apagada' | 'publicada' | 'pausada';
  readonly publicadaEn: Date | null;
  /** Sin revisar. */
  readonly ajustes: unknown;
  readonly version: number;
}

export async function leerAjustes(tx: Transaccion, { organizacionId, sucursalId }: DondeSeReserva): Promise<AjustesGuardados | null> {
  const fila = await tx
    .selectFrom('reservas_ajustes')
    .select(['estado', 'publicada_en as publicadaEn', 'ajustes', 'version'])
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .$narrowType<{ estado: AjustesGuardados['estado'] }>()
    .executeTakeFirst();
  return fila ?? null;
}

/** Guarda sobre la versión que se vio (0: nunca se había guardado) y contesta la nueva. Nulo: alguien más guardó antes. */
export async function guardarAjustes(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeReserva,
  { ajustes, version, empleadoId, ahora }: {
    readonly ajustes: AjustesDeReservas;
    readonly version: number;
    readonly empleadoId: string;
    readonly ahora: Date;
  },
): Promise<number | null> {
  const valores = { ajustes: JSON.stringify(ajustes), empleado_id: empleadoId, updated_at: ahora };
  const fila =
    version === 0
      ? await tx
          .insertInto('reservas_ajustes')
          .values({ ...valores, sucursal_id: sucursalId, organizacion_id: organizacionId })
          .onConflict((ya) => ya.column('sucursal_id').doNothing())
          .returning('version')
          .executeTakeFirst()
      : await tx
          .updateTable('reservas_ajustes')
          .set({ ...valores, version: version + 1 })
          .where('organizacion_id', '=', organizacionId)
          .where('sucursal_id', '=', sucursalId)
          .where('version', '=', version)
          .returning('version')
          .executeTakeFirst();
  return fila?.version ?? null;
}

/** Contesta si había ajustes guardados que abrir o cerrar. */
export async function ponerEstado(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeReserva,
  { estado, empleadoId, ahora }: {
    readonly estado: AjustesGuardados['estado'];
    readonly empleadoId: string;
    readonly ahora: Date;
  },
): Promise<boolean> {
  const { numUpdatedRows } = await tx
    .updateTable('reservas_ajustes')
    .set({
      estado,
      empleado_id: empleadoId,
      updated_at: ahora,
      ...(estado === 'publicada' && { publicada_en: sql<Date>`coalesce(publicada_en, ${ahora})` }),
    })
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
}

// ── Lo que estorba ──────────────────────────────────────────────────────────

/** Las que apuntó el equipo no dicen cuánto duran, y de una mesa con gente se sabe desde cuándo. */
export interface EstorbaEnLaCasa {
  readonly mesaId: string;
  readonly que: 'reserva' | 'gente' | 'fuera' | 'cerrada';
  readonly dia: string | null;
  readonly hora: string | null;
  readonly desde: Date | null;
  readonly personas: number;
}

export async function estorbosDeLaCasa(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeReserva,
  { desde, hasta }: { readonly desde: string; readonly hasta: string },
): Promise<readonly EstorbaEnLaCasa[]> {
  const { rows } = await sql<EstorbaEnLaCasa>`
    with las_mias as (
      select id, capacidad, estado, ocupada_desde, personas_actuales, zona_id from mesas
       where organizacion_id = ${organizacionId} and sucursal_id = ${sucursalId} and activa
    )
    select m.id as "mesaId", 'reserva' as que, to_char(r.dia, 'YYYY-MM-DD') as dia, r.hora, null::timestamptz as desde,
           r.personas::int as personas
      from las_mias m join reservas_mesa r on r.mesa_id = m.id
     where r.estado = 'apartada' and r.dia between ${desde}::date and ${hasta}::date
    union all
    select id, 'gente', null, null, ocupada_desde, personas_actuales::int from las_mias where estado <> 'libre'
    union all
    select m.id, 'fuera', null, null, null, 0
      from las_mias m join mesas_fuera_de_servicio f on f.mesa_id = m.id and f.hasta is null
    union all
    select m.id, 'cerrada', null, null, null, 0
      from las_mias m join secciones_cerradas c on c.zona_id = m.zona_id and c.sucursal_id = ${sucursalId} and c.hasta is null
  `.execute(tx);
  return rows;
}

export interface OcupaEnLinea {
  readonly reservaId: string;
  readonly mesaId: string | null;
  readonly dia: string;
  readonly desde: number;
  readonly hasta: number;
  readonly personas: number;
}

/** Lo vencido no estorba aunque siga escrito, ni las que ya se levantaron. */
const viva = (ahora: Date) =>
  sql<boolean>`(r.estado in ('confirmada', 'sentada') or (r.estado in ('por-pagar', 'por-contestar') and r.vence_en > ${ahora}))`;

export function ocupadoEnLinea(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeReserva,
  { desde, hasta, ahora, menos }: {
    readonly desde: string;
    readonly hasta: string;
    readonly ahora: Date;
    /** La que se está cambiando: su propio lugar cuenta como libre. */
    readonly menos: string | null;
  },
): Promise<readonly OcupaEnLinea[]> {
  return tx
    .selectFrom('reservas_linea as r')
    .select([
      'r.id as reservaId',
      // Ya sentada, su mesa la ocupa la gente: si se fueron antes, se puede volver a dar.
      sql<string | null>`case when r.estado = 'sentada' then null else r.mesa_id end`.as('mesaId'),
      sql<string>`to_char(r.dia, 'YYYY-MM-DD')`.as('dia'),
      'r.desde',
      'r.hasta',
      'r.personas',
    ])
    .where('r.organizacion_id', '=', organizacionId)
    .where('r.sucursal_id', '=', sucursalId)
    .where(sql<boolean>`r.dia between ${desde}::date and ${hasta}::date`)
    .where(viva(ahora))
    .$if(menos !== null, (consulta) => consulta.where('r.id', '<>', menos ?? ''))
    .execute();
}

export interface MesaApartadaEnLinea {
  readonly reservaId: string;
  readonly mesaId: string;
  readonly numero: number;
  readonly dia: string;
  readonly desde: number;
  readonly hasta: number;
  /** «HH:MM», para decirla. */
  readonly hora: string;
}

const LA_HORA = sql<string>`to_char(time '00:00' + r.desde * interval '1 minute', 'HH24:MI')`;

/** La sucursal de esa mesa, si alguna vez configuró sus reservas. */
export async function sucursalConReservas(tx: Transaccion, organizacionId: string, mesaId: string): Promise<string | null> {
  const fila = await tx
    .selectFrom('mesas as m')
    .innerJoin('reservas_ajustes as a', 'a.sucursal_id', 'm.sucursal_id')
    .select('a.sucursal_id as sucursalId')
    .where('m.organizacion_id', '=', organizacionId)
    .where('m.id', '=', mesaId)
    .executeTakeFirst();
  return fila?.sucursalId ?? null;
}

/** Las que alguien espera esos días con su mesa puesta, por hora. */
export async function mesasApartadas(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeReserva,
  { desde, hasta, ahora }: { readonly desde: string; readonly hasta: string; readonly ahora: Date },
): Promise<readonly MesaApartadaEnLinea[]> {
  return tx
    .selectFrom('reservas_linea as r')
    .innerJoin('mesas as m', 'm.id', 'r.mesa_id')
    .select([
      'r.id as reservaId', 'm.id as mesaId', 'm.numero', sql<string>`to_char(r.dia, 'YYYY-MM-DD')`.as('dia'), 'r.desde', 'r.hasta',
      LA_HORA.as('hora'),
    ])
    .where('r.organizacion_id', '=', organizacionId)
    .where('r.sucursal_id', '=', sucursalId)
    .where(sql<boolean>`r.dia between ${desde}::date and ${hasta}::date`)
    .where('r.estado', '<>', 'sentada')
    .where(viva(ahora))
    .orderBy('r.inicia')
    .execute();
}

/** Las que esperan esas mesas, de hoy en adelante. La más próxima primero. */
export async function porVenirEnMesas(
  tx: Transaccion,
  organizacionId: string,
  mesaIds: readonly string[],
  { hoy, ahora }: { readonly hoy: string; readonly ahora: Date },
): Promise<readonly { readonly mesaId: string; readonly dia: string; readonly hora: string }[]> {
  const { rows } = await sql<{ mesaId: string; dia: string; hora: string }>`
    select r.mesa_id as "mesaId", to_char(r.dia, 'YYYY-MM-DD') as dia, ${LA_HORA} as hora
      from reservas_linea r
     where r.organizacion_id = ${organizacionId} and r.mesa_id = any(${mesaIds}::uuid[])
       and r.dia >= ${hoy}::date and r.estado <> 'sentada' and ${viva(ahora)}
     order by r.dia, r.desde
  `.execute(tx);
  return rows;
}

// ── Candados ────────────────────────────────────────────────────────────────

/**
 * Siempre en este orden, para que dos nunca se esperen entre sí: la persona, luego los días de la sucursal (el menor
 * primero) y luego las mesas. Con la persona apartada, nadie más cambia sus reservas.
 */
export async function apartarSuPersona(tx: Transaccion, organizacionId: string, personaId: string): Promise<void> {
  await tx
    .selectFrom('reservas_personas')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', personaId)
    .forNoKeyUpdate()
    .execute();
}

const elQueSigue = (dia: string): string => new Date(Date.parse(`${dia}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Cada uno con el que sigue: lo de esta noche puede alargarse hasta mañana, y quien aparta mañana también espera. */
export async function apartarDias(tx: Transaccion, sucursalId: string, dias: readonly string[]): Promise<void> {
  for (const dia of [...new Set(dias.flatMap((uno) => [uno, elQueSigue(uno)]))].sort()) {
    await sql`select pg_advisory_xact_lock(hashtextextended(${`reservas:${sucursalId}:${dia}`}, 0))`.execute(tx);
  }
}

// ── De quién es ─────────────────────────────────────────────────────────────

export interface PersonaQueReserva {
  readonly id: string;
  readonly visitas: number;
  readonly faltas: number;
  readonly bloqueada: boolean;
}

const suPersona = ['id', 'visitas', 'faltas', sql<boolean>`bloqueada_en is not null`.as('bloqueada')] as const;

/** La de ese teléfono, apartada. Si nunca ha venido, se le abre su renglón. */
export function apartarPersona(tx: Transaccion, organizacionId: string, telefonoHuella: string, ahora: Date): Promise<PersonaQueReserva> {
  return tx
    .insertInto('reservas_personas')
    .values({ organizacion_id: organizacionId, telefono_huella: telefonoHuella, ultima_en: ahora })
    // Escribe lo mismo: así también queda apartada la que ya estaba.
    .onConflict((ya) => ya.columns(['organizacion_id', 'telefono_huella']).doUpdateSet({ telefono_huella: telefonoHuella }))
    .returning([...suPersona])
    .executeTakeFirstOrThrow();
}

export async function contarEnPersona(
  tx: Transaccion,
  organizacionId: string,
  personaId: string,
  { visitas = 0, faltas = 0, ahora }: { readonly visitas?: number; readonly faltas?: number; readonly ahora: Date },
): Promise<void> {
  await tx
    .updateTable('reservas_personas')
    .set({
      visitas: sql<number>`greatest(visitas + ${visitas}, 0)`,
      faltas: sql<number>`greatest(faltas + ${faltas}, 0)`,
      ultima_en: ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', personaId)
    .execute();
}

/** Contesta si cambió algo: bloquear a quien ya lo estaba no vuelve a escribir quién lo hizo. */
export async function bloquearPersona(
  tx: Transaccion,
  organizacionId: string,
  personaId: string,
  porQuien: { readonly empleadoId: string; readonly sucursalId: string; readonly ahora: Date } | null,
): Promise<boolean> {
  const { numUpdatedRows } = await tx
    .updateTable('reservas_personas')
    .set({
      bloqueada_en: porQuien?.ahora ?? null,
      bloqueada_por: porQuien?.empleadoId ?? null,
      bloqueada_sucursal_id: porQuien?.sucursalId ?? null,
      ...(porQuien !== null && { ultima_en: porQuien.ahora }),
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', personaId)
    .where('bloqueada_en', porQuien === null ? 'is not' : 'is', null)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
}

export interface Bloqueada {
  readonly bloqueo: string;
  /** Vacío si se bloqueó en otra sucursal, o si sus datos ya se borraron. */
  readonly quien: string;
  readonly desde: Date;
}

/** Las de todo el negocio. Su nombre, sólo en la sucursal donde se bloqueó y tal como lo dio ahí. */
export async function bloqueadas(
  tx: Transaccion,
  { organizacionId, sucursalId }: { readonly organizacionId: string; readonly sucursalId: string | null },
): Promise<readonly Bloqueada[]> {
  const { rows } = await sql<Bloqueada>`
    select p.id as bloqueo, p.bloqueada_en as desde,
           coalesce((select r.nombre from reservas_linea r where r.persona_id = p.id and r.nombre is not null
                      and r.sucursal_id = p.bloqueada_sucursal_id and r.sucursal_id = ${sucursalId}
                      order by r.creada_en desc limit 1), '') as quien
      from reservas_personas p
     where p.organizacion_id = ${organizacionId} and p.bloqueada_en is not null
     order by p.bloqueada_en desc limit 200
  `.execute(tx);
  return rows;
}

// ── Las reservas ────────────────────────────────────────────────────────────

export interface ReservaGuardada {
  readonly id: string;
  readonly sucursalId: string;
  readonly folio: string;
  readonly estado: EstadoDeReserva;
  readonly dia: string;
  readonly min: number;
  readonly hasta: number;
  readonly inicia: Date;
  readonly personas: number;
  readonly zonaId: string | null;
  readonly mesaId: string | null;
  readonly laEligio: boolean;
  readonly personaId: string;
  readonly nombre: string | null;
  readonly telefono: string | null;
  readonly respuestas: Readonly<Partial<Record<PreguntaDeReserva, string>>>;
  readonly pide: PideDeReserva;
  readonly cancela: AjustesDeReservas['cancela'];
  readonly vence: Date | null;
  readonly cambios: number;
  readonly vuelta: number;
  readonly cambioHuella: string | null;
  readonly cuentaId: string | null;
  /** Ya estaban en esa cuenta cuando se dijo que eran ellos. */
  readonly yaEstaban: boolean;
  readonly creada: Date;
  readonly visitas: number;
  readonly faltas: number;
  readonly bloqueada: boolean;
  /** Dónde está: donde se sentó, o la mesa que la espera. Con su nombre y su sección de hoy. */
  readonly dondeId: string | null;
  readonly mesa: string | null;
  readonly zona: string | null;
  readonly pagos: readonly PagoGuardado[];
}

const lasReservas = (tx: Transaccion, organizacionId: string) =>
  tx
    .selectFrom('reservas_linea as r')
    .innerJoin('reservas_personas as p', 'p.id', 'r.persona_id')
    .leftJoin('mesas as m', (une) => une.on(sql<boolean>`m.id = coalesce(r.sentada_en, r.mesa_id)`))
    .leftJoin('zonas as z', (une) => une.on(sql<boolean>`z.id = case when r.sentada_en is null then r.zona_id else m.zona_id end`))
    .select([
      'r.id', 'r.sucursal_id as sucursalId', 'r.folio', 'r.estado', sql<string>`to_char(r.dia, 'YYYY-MM-DD')`.as('dia'),
      'r.desde as min', 'r.hasta', 'r.inicia', 'r.personas', 'r.zona_id as zonaId', 'r.mesa_id as mesaId', 'r.la_eligio as laEligio',
      'r.persona_id as personaId', 'r.nombre', 'r.telefono', 'r.respuestas', 'r.pide', 'r.cancela', 'r.vence_en as vence',
      'r.cambios', 'r.vuelta', 'r.cambio_huella as cambioHuella', 'r.cuenta_id as cuentaId', 'r.ya_estaban as yaEstaban', 'r.creada_en as creada',
      'p.visitas', 'p.faltas', sql<boolean>`p.bloqueada_en is not null`.as('bloqueada'),
      'm.id as dondeId', sql<string | null>`coalesce(m.nombre, m.numero::text)`.as('mesa'), 'z.nombre as zona', PAGOS_DE_LA_RESERVA.as('pagos'),
    ])
    .where('r.organizacion_id', '=', organizacionId)
    .$narrowType<Pick<ReservaGuardada, 'estado' | 'respuestas' | 'pide' | 'cancela'>>();

export async function leerReserva(tx: Transaccion, organizacionId: string, reservaId: string): Promise<ReservaGuardada | null> {
  return (await lasReservas(tx, organizacionId).where('r.id', '=', reservaId).executeTakeFirst()) ?? null;
}

/** La misma, con su persona apartada para que nadie más la cambie. */
export async function tomarReserva(tx: Transaccion, organizacionId: string, reservaId: string): Promise<ReservaGuardada | null> {
  const vista = await leerReserva(tx, organizacionId, reservaId);
  if (vista === null) return null;
  await apartarSuPersona(tx, organizacionId, vista.personaId);
  return leerReserva(tx, organizacionId, reservaId);
}

/** Cuántas entraron desde entonces: si de pronto llegan muchas, las que siguen las ve una persona. */
export async function cuantasDesde(tx: Transaccion, { organizacionId, sucursalId }: DondeSeReserva, desde: Date): Promise<number> {
  const { cuantas } = await tx
    .selectFrom('reservas_linea')
    .select(sql<number>`count(*)::int`.as('cuantas'))
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('creada_en', '>', desde)
    .executeTakeFirstOrThrow();
  return cuantas;
}

export async function porIntento(tx: Transaccion, organizacionId: string, intentoHuella: string): Promise<ReservaGuardada | null> {
  return (await lasReservas(tx, organizacionId).where('r.intento_huella', '=', intentoHuella).executeTakeFirst()) ?? null;
}

/** Las que ese teléfono tiene por delante, la más próxima primero. */
export const porVenirDe = (tx: Transaccion, organizacionId: string, telefonoHuella: string, ahora: Date): Promise<readonly ReservaGuardada[]> =>
  lasReservas(tx, organizacionId)
    .where('p.telefono_huella', '=', telefonoHuella)
    .where(viva(ahora))
    .where(sql<boolean>`r.inicia + make_interval(mins => r.hasta - r.desde) > ${ahora}`)
    .orderBy('r.inicia')
    .limit(20)
    .execute();

export const delDia = (tx: Transaccion, { organizacionId, sucursalId }: DondeSeReserva, dia: string): Promise<readonly ReservaGuardada[]> =>
  lasReservas(tx, organizacionId)
    .where('r.sucursal_id', '=', sucursalId)
    .where('r.dia', '=', sql<string>`${dia}::date`)
    .orderBy('r.desde')
    .orderBy('r.creada_en')
    .limit(500)
    .execute();

export interface CuantasHay {
  readonly dia: string;
  readonly reservas: number;
  readonly personas: number;
}

/** Cuántas quedan en pie cada uno de esos días, también si no hay ninguna. */
export async function cuantasPorDia(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeReserva,
  dias: readonly string[],
  ahora: Date,
): Promise<readonly CuantasHay[]> {
  const { rows } = await sql<CuantasHay>`
    select d.dia, count(r.id)::int as reservas, coalesce(sum(r.personas), 0)::int as personas
      from unnest(${dias as string[]}::text[]) with ordinality as d(dia, orden)
      left join reservas_linea r on r.dia = d.dia::date and r.organizacion_id = ${organizacionId}
        and r.sucursal_id = ${sucursalId}
        and (r.estado in ('confirmada', 'sentada', 'no-llego') or (r.estado = 'por-contestar' and r.vence_en > ${ahora}))
     group by d.dia, d.orden order by d.orden
  `.execute(tx);
  return rows;
}

/** Lo que espera respuesta, de cualquier día: lo que antes se vence, primero. */
export const porContestar = (tx: Transaccion, { organizacionId, sucursalId }: DondeSeReserva, ahora: Date): Promise<readonly ReservaGuardada[]> =>
  lasReservas(tx, organizacionId)
    .where('r.sucursal_id', '=', sucursalId)
    .where('r.estado', '=', 'por-contestar')
    .where('r.vence_en', '>', ahora)
    .orderBy('r.vence_en')
    .limit(200)
    .execute();

/**
 * Las que tienen un pago por otro monto, uno que el proveedor no pudo mover, las que se vencieron con dinero dentro, y las que
 * pagaron, ya pasó su día y nadie ha dicho si llegaron.
 */
export const conDineroPorRevisar = (
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeReserva,
  { hoy, ahora }: { readonly hoy: string; readonly ahora: Date },
): Promise<readonly ReservaGuardada[]> =>
  lasReservas(tx, organizacionId)
    .where('r.sucursal_id', '=', sucursalId)
    .where(sql<boolean>`exists (select 1 from reservas_pagos x where x.reserva_id = r.id
      and (x.estado in ('raro', 'atorado')
        or (x.estado = 'pagado' and (r.vence_en <= ${ahora} or (r.estado = 'confirmada' and r.dia < ${hoy}::date)))))`)
    .orderBy('r.inicia')
    .limit(200)
    .execute();

export interface CitaPorGuardar {
  readonly dia: string;
  readonly min: number;
  readonly hasta: number;
  readonly inicia: Date;
  readonly personas: number;
  readonly zonaId: string | null;
  readonly mesaId: string | null;
  readonly laEligio: boolean;
  readonly estado: EstadoDeReserva;
  readonly vence: Date | null;
  readonly pide: PideDeReserva;
}

const enFila = ({ dia, min, hasta, inicia, personas, zonaId, mesaId, laEligio, estado, vence, pide }: CitaPorGuardar) => ({
  dia: sql<string>`${dia}::date`, desde: min, hasta, inicia, personas, zona_id: zonaId, mesa_id: mesaId, la_eligio: laEligio, estado,
  vence_en: vence, pide: JSON.stringify(pide),
});

/** Nulo: ese folio ya lo tiene otra. */
export async function crearReserva(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeReserva,
  cita: CitaPorGuardar & {
    readonly folio: string;
    readonly personaId: string;
    readonly nombre: string;
    readonly telefono: string;
    readonly respuestas: ReservaGuardada['respuestas'];
    readonly cancela: AjustesDeReservas['cancela'];
    readonly intentoHuella: string;
    readonly aviso: string;
    readonly ahora: Date;
  },
): Promise<string | null> {
  const fila = await tx
    .insertInto('reservas_linea')
    .values({
      ...enFila(cita),
      organizacion_id: organizacionId,
      sucursal_id: sucursalId,
      folio: cita.folio,
      persona_id: cita.personaId,
      nombre: cita.nombre,
      telefono: cita.telefono,
      respuestas: JSON.stringify(cita.respuestas),
      cancela: JSON.stringify(cita.cancela),
      intento_huella: cita.intentoHuella,
      aviso: cita.aviso,
      creada_en: cita.ahora,
    })
    .onConflict((ya) => ya.columns(['sucursal_id', 'folio']).where('borrada_en', 'is', null).doNothing())
    .returning('id')
    .executeTakeFirst();
  return fila?.id ?? null;
}

export async function cambiarCita(
  tx: Transaccion,
  organizacionId: string,
  reservaId: string,
  { cita, respuestas, cambioHuella }: {
    readonly cita: CitaPorGuardar;
    readonly respuestas: ReservaGuardada['respuestas'];
    readonly cambioHuella: string;
  },
): Promise<void> {
  await tx
    .updateTable('reservas_linea')
    .set({
      ...enFila(cita),
      respuestas: JSON.stringify(respuestas),
      cambio_huella: cambioHuella,
      cambios: sql<number>`cambios + 1`,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', reservaId)
    .execute();
}

export async function ponerEstadoDeReserva(
  tx: Transaccion,
  organizacionId: string,
  reservaId: string,
  { estado, vence = null, cuentaId, sentadaEn = null, yaEstaban = false }: {
    readonly estado: EstadoDeReserva;
    readonly vence?: Date | null;
    /** Sin decirla, se queda la que tenga. */
    readonly cuentaId?: string | null;
    readonly sentadaEn?: string | null;
    readonly yaEstaban?: boolean;
  },
): Promise<void> {
  await tx
    .updateTable('reservas_linea')
    .set({ estado, vence_en: vence, sentada_en: sentadaEn, ya_estaban: yaEstaban, ...(cuentaId !== undefined && { cuenta_id: cuentaId }) })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', reservaId)
    .execute();
}

/** Nula: se queda sin mesa, y alguien le pone otra. */
export async function ponerMesa(
  tx: Transaccion,
  organizacionId: string,
  reservaId: string,
  { mesaId, zonaId }: { readonly mesaId: string | null; readonly zonaId: string | null },
): Promise<void> {
  await tx
    .updateTable('reservas_linea')
    .set({ mesa_id: mesaId, zona_id: zonaId })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', reservaId)
    .execute();
}

// ── El candado de la mesa ───────────────────────────────────────────────────

/** Lo de una reserva vencida sigue escrito: primero se quita, o no dejaría pasar a la que sigue. */
export async function soltarVencidas(tx: Transaccion, { organizacionId, sucursalId }: DondeSeReserva, dia: string, ahora: Date): Promise<void> {
  await sql`
    delete from reservas_ocupa o using reservas_linea r
     where r.id = o.reserva_id and r.organizacion_id = ${organizacionId} and r.sucursal_id = ${sucursalId}
       and o.dia between ${dia}::date and ${dia}::date + 2 and r.vence_en <= ${ahora}
  `.execute(tx);
}

const CUARTOS_DE_UN_DIA = 96;
/** Aparta la mesa de cuarto en cuarto de hora. Falso: alguien ya tiene alguno, y no se apartó nada. */
export async function ocuparMesa(
  tx: Transaccion,
  organizacionId: string,
  { reservaId, mesaId, dia, min, hasta }: {
    readonly reservaId: string;
    readonly mesaId: string;
    readonly dia: string;
    readonly min: number;
    readonly hasta: number;
  },
): Promise<boolean> {
  const cuantos = (hasta - min) / 15;
  const { rows } = await sql<{ n: number }>`
    with suya as (
      -- Si en este instante la están quitando del mapa, se espera a ver en qué queda.
      select id from mesas where id = ${mesaId} and organizacion_id = ${organizacionId} and activa for share
    ), puestos as (
      insert into reservas_ocupa (mesa_id, dia, cuarto, organizacion_id, reserva_id)
      select suya.id, ${dia}::date + c / ${CUARTOS_DE_UN_DIA}::int, c % ${CUARTOS_DE_UN_DIA}::int, ${organizacionId}, ${reservaId}
        from suya, generate_series(${min / 15}::int, ${hasta / 15 - 1}::int) c
      on conflict do nothing returning 1
    ) select count(*)::int as n from puestos
  `.execute(tx);
  if (rows[0]?.n === cuantos) return true;
  await soltarMesa(tx, organizacionId, reservaId);
  return false;
}

export async function soltarMesa(tx: Transaccion, organizacionId: string, reservaId: string): Promise<void> {
  await tx.deleteFrom('reservas_ocupa').where('organizacion_id', '=', organizacionId).where('reserva_id', '=', reservaId).execute();
}

// ── Olvidar ─────────────────────────────────────────────────────────────────

/** Quita quién era de las viejas, unas cuantas cada vez. Las alergias son de salud: se van al día siguiente. */
export async function olvidarViejas(
  tx: Transaccion,
  { organizacionId, sucursalId }: DondeSeReserva,
  { hoy, guardaDias, ahora }: { readonly hoy: string; readonly guardaDias: number; readonly ahora: Date },
): Promise<void> {
  await sql`
    update reservas_linea set nombre = null, telefono = null, respuestas = '{}', borrada_en = ${ahora}
     where id in (select id from reservas_linea
                   where organizacion_id = ${organizacionId} and sucursal_id = ${sucursalId} and borrada_en is null
                     and dia < ${hoy}::date - ${guardaDias}::int
                   order by dia limit 50 for update skip locked)
  `.execute(tx);
  await sql`
    update reservas_linea set respuestas = respuestas - 'alergias'
     where id in (select id from reservas_linea
                   where organizacion_id = ${organizacionId} and sucursal_id = ${sucursalId} and borrada_en is null
                     and dia < ${hoy}::date and respuestas ? 'alergias'
                   limit 50 for update skip locked)
  `.execute(tx);
  await sql`
    update reservas_personas set faltas = 0
     where id in (select id from reservas_personas
                   where organizacion_id = ${organizacionId} and faltas > 0
                     and ultima_en < ${ahora}::timestamptz - interval '1 year'
                   limit 50 for update skip locked)
  `.execute(tx);
}
