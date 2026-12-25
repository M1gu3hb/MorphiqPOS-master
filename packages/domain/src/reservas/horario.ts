import type { AjustesDeReservas, TramoAbierto } from '@morphiqpos/contracts';

import { horaCambioDeDia } from '../tiempo/index.ts';
import { cercaDe } from './reglas.ts';
import { acabaElDia, aMinutos, diaDeSemana, sumaDias } from './reloj.ts';

/** El horario del negocio. Es uno solo: el de las reservas en línea y el de quien reserva a mano. */

export type Horario = Pick<AjustesDeReservas, 'semana' | 'cerrados'>;

const suyos = ({ semana, cerrados }: Horario, dia: string) =>
  cerrados.includes(dia) ? [] : (semana[diaDeSemana(dia)] ?? []).map((tramo) => ({ dia, ...tramo }));

/**
 * A qué horas abre en ese día de trabajo, que acaba a su hora de cambio: lo que se alarga de la noche de ayer entra, y la
 * madrugada de mañana también. Vacío: no abre.
 */
export function abiertoEn(horario: Horario, dia: string, horaCambio?: string | null): readonly TramoAbierto[] {
  const [empieza, acaba] = [aMinutos(horaCambioDeDia(horaCambio)), acabaElDia(horaCambio)];
  const ratos = [-1, 0, 1].flatMap((cuantos) => suyos(horario, sumaDias(dia, cuantos)));
  return cercaDe(ratos, dia)
    .map(({ desde, hasta }) => ({ desde: Math.max(desde, empieza), hasta: Math.min(hasta, acaba) }))
    .filter(({ desde, hasta }) => desde < hasta)
    .sort((uno, otro) => uno.desde - otro.desde)
    .reduce<readonly TramoAbierto[]>((juntos, uno) => {
      const ultimo = juntos.at(-1);
      // De corrido, es el mismo rato.
      return ultimo === undefined || uno.desde > ultimo.hasta
        ? [...juntos, uno]
        : [...juntos.slice(0, -1), { desde: ultimo.desde, hasta: Math.max(ultimo.hasta, uno.hasta) }];
    }, []);
}

/** A la hora en que cierra ya no. */
export const estaAbierto = (abre: readonly TramoAbierto[], min: number): boolean =>
  abre.some(({ desde, hasta }) => desde <= min && min < hasta);
