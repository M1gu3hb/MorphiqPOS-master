import { aMinutos, diaDeSemana, entreDias, instanteDe, sumaDias } from '@morphiqpos/domain/reservas';

/** Las fechas del guion. Lo que pasó se cuenta hacia atrás desde el día de la expo, para que ese día siempre amanezca igual. */

/** Cuántos días de ventas hay antes del primer día en que se va a ver. */
export const DIAS_DE_HISTORIA = 21;

export interface Calendario {
  /** El día de la expo, `AAAA-MM-DD`. */
  readonly para: string;
  /** El de la primera venta. */
  readonly desde: string;
  /** Un día antes: cuando se puso todo. */
  readonly inicio: string;
  /** Hace tantos días, contando desde el de la expo. */
  dia(hace: number): string;
  /** Cuántos días antes de la expo es ése. Negativo, después. */
  hace(dia: string): number;
  a(dia: string, hora: string): Date;
  /** Del 1 al 7, empezando en lunes. */
  deSemana(dia: string): number;
}

export function calendarioPara(para: string, zona: string, desde: string = sumaDias(para, -DIAS_DE_HISTORIA)): Calendario {
  return {
    para,
    desde,
    inicio: sumaDias(desde, -1),
    dia: (hace) => sumaDias(para, -hace),
    hace: (dia) => entreDias(dia, para),
    a: (dia, hora) => instanteDe({ dia, min: aMinutos(hora) }, zona),
    deSemana: (dia) => diaDeSemana(dia) || 7,
  };
}

/** Del primero al último, los dos incluidos. */
export const losDias = (desde: string, hasta: string): readonly string[] =>
  Array.from({ length: Math.max(0, entreDias(desde, hasta) + 1) }, (_, i) => sumaDias(desde, i));

export const masTarde = (en: Date, minutos: number): Date => new Date(en.getTime() + minutos * 60_000);
