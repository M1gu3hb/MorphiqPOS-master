/**
 * El día de trabajo y la caja que se quedó abierta de otro día (DP-26).
 *
 * Si nadie hace el corte de una caja y se sigue cobrando en ella, las ventas de hoy se suman al corte
 * de otro día y el sistema espera un efectivo que no está en el cajón. Por eso una caja abierta en un
 * día de trabajo ANTERIOR no cobra hasta hacer su corte.
 *
 * El día de trabajo no es el del calendario: empieza a las 05:00 (o a la hora que diga el negocio), en
 * su zona horaria. Quien cierra a la 01:30 sigue en «su» día, y la caja de anoche no se vuelve «de
 * ayer» mientras cobra la última mesa.
 */

import { ZONA_DEL_NEGOCIO, fechaYHoraDelNegocio } from './fecha-del-negocio.ts';

/** La clave en la configuración del negocio: «HH:MM», hora local. */
export const CLAVE_HORA_CAMBIO_DE_DIA = 'hora_cambio_de_dia';
export const HORA_CAMBIO_DE_DIA_POR_OMISION = '05:00';

const HORA = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

/** ¿Es una «HH:MM» que se pueda guardar? */
export function esHoraCambioDeDia(valor: unknown): valor is string {
  return typeof valor === 'string' && HORA.test(valor);
}

/** La hora guardada, o la de fábrica: una configuración rota no le cierra la caja a nadie. */
export function horaCambioDeDia(valor: unknown): string {
  const limpia = typeof valor === 'string' ? valor.trim() : valor;
  return esHoraCambioDeDia(limpia) ? limpia : HORA_CAMBIO_DE_DIA_POR_OMISION;
}

/**
 * La zona, si se entiende; si no, la de fábrica. Postgres acepta nombres que `Intl` rechaza, y una
 * zona rara no debe tumbar el cobro y además el corte, que es la salida.
 */
export function zonaUsable(zona: unknown): string {
  const limpia = typeof zona === 'string' ? zona.trim() : '';
  if (limpia === '') return ZONA_DEL_NEGOCIO;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: limpia });
    return limpia;
  } catch {
    return ZONA_DEL_NEGOCIO;
  }
}

export interface OpcionesDelDia {
  /** «HH:MM» local en que empieza el día de trabajo. */
  readonly horaCambio?: string | null | undefined;
  readonly zona?: string | null | undefined;
}

/**
 * El día de trabajo de un instante, `AAAA-MM-DD`. Con 05:00, el sábado a las 04:59 todavía es viernes.
 * `null` si el instante no se entiende.
 */
export function diaDeTrabajo(instante: Date, opciones: OpcionesDelDia = {}): string | null {
  const [dia, hora] = fechaYHoraDelNegocio(instante, zonaUsable(opciones.zona)).split(' ');
  if (dia === undefined || hora === undefined) return null;
  return hora < horaCambioDeDia(opciones.horaCambio) ? diaAnterior(dia) : dia;
}

function aTantosDias(dia: string, cuantos: number): string {
  const fecha = new Date(`${dia}T12:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + cuantos);
  return fecha.toISOString().slice(0, 10);
}
/** El día de antes en el calendario, `AAAA-MM-DD`. */
export const diaAnterior = (dia: string): string => aTantosDias(dia, -1);
/** El de después. */
export const diaSiguiente = (dia: string): string => aTantosDias(dia, 1);

/**
 * ¿La caja se abrió en un día de trabajo anterior al de `ahora`? Si la hora de apertura no se
 * entiende, no: ante la duda no se le cierra la caja a nadie.
 */
export function cajaPendienteDeCorte(
  abiertaEn: Date,
  ahora: Date,
  opciones: OpcionesDelDia = {},
): boolean {
  const deLaCaja = diaDeTrabajo(abiertaEn, opciones);
  const deHoy = diaDeTrabajo(ahora, opciones);
  return deLaCaja !== null && deHoy !== null && deLaCaja < deHoy;
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const;

/** «domingo 22-11», como lo dice la gente. */
export function diaEnPalabras(dia: string): string {
  const nombre = DIAS[new Date(`${dia}T12:00:00Z`).getUTCDay()] ?? '';
  return `${nombre} ${dia.slice(8, 10)}-${dia.slice(5, 7)}`.trim();
}

/** El aviso, igual en el servidor y en la pantalla. */
export function avisoDeCajaPendiente(nombreDeLaCaja: string, dia: string): string {
  return `«${nombreDeLaCaja}» sigue abierta desde el ${diaEnPalabras(dia)}. Haz su corte antes de cobrar.`;
}
