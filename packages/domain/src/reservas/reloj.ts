import { fechaYHoraDelNegocio, horaCambioDeDia, zonaUsable, type OpcionesDelDia } from '../tiempo/index.ts';

/** El día y la hora del negocio al reservar. Un día acaba a su hora de cambio, no a las doce: la 01:30 es el minuto 1530. */

const MINUTO = 60_000;
const UN_DIA = 1_440;

const enLondres = (dia: string): number => Date.parse(`${dia}T00:00:00Z`);
const aTexto = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** ¿Es un día de verdad? «2026-02-30» no. */
export function esDia(texto: string): boolean {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(texto)) return false;
  const ms = enLondres(texto);
  return !Number.isNaN(ms) && aTexto(ms) === texto;
}
export const sumaDias = (dia: string, cuantos: number): string => aTexto(enLondres(dia) + cuantos * UN_DIA * MINUTO);
export const entreDias = (de: string, a: string): number => Math.round((enLondres(a) - enLondres(de)) / (UN_DIA * MINUTO));
/** 0 es domingo. */
export const diaDeSemana = (dia: string): number => new Date(enLondres(dia)).getUTCDay();

/** Lo que marca la pared en ese instante, como si fuera hora de Londres. */
const pared = (ms: number, zona: string): number =>
  Date.parse(`${fechaYHoraDelNegocio(new Date(ms), zona).replace(' ', 'T')}Z`);

export interface HoraDePared {
  readonly dia: string;
  readonly min: number;
}

/** El día de trabajo y el minuto de un instante. */
export function paredDe(instante: Date, { zona, horaCambio }: OpcionesDelDia = {}): HoraDePared {
  const marca = pared(instante.getTime(), zonaUsable(zona));
  const dia = aTexto(marca);
  const min = Math.floor((marca - enLondres(dia)) / MINUTO);
  const cambio = aMinutos(horaCambioDeDia(horaCambio));
  return min < cambio ? { dia: sumaDias(dia, -1), min: min + UN_DIA } : { dia, min };
}

/** El instante en que la pared marca eso. La hora que se salta el horario de verano cae en la que sigue. */
export function instanteDe({ dia, min }: HoraDePared, zona?: string | null): Date {
  const laZona = zonaUsable(zona);
  const quiere = enLondres(dia) + min * MINUTO;
  const primero = quiere - (pared(quiere, laZona) - quiere);
  const segundo = quiere - (pared(primero, laZona) - primero);
  return new Date(pared(segundo, laZona) === quiere ? segundo : Math.max(primero, segundo));
}

/** «HH:MM» en minutos. */
export const aMinutos = (hora: string): number => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/** El minuto en que acaba el día de trabajo: a las 5:00, el 1740. */
export const acabaElDia = (horaCambio?: string | null): number => UN_DIA + aMinutos(horaCambioDeDia(horaCambio));

/** La hora de una reserva de la casa: las 00:30 de esta noche son el minuto 1470. */
export function minutoDeLaNoche(hora: string, horaCambio?: string | null): number {
  const min = aMinutos(hora);
  return min < aMinutos(horaCambioDeDia(horaCambio)) ? min + UN_DIA : min;
}
