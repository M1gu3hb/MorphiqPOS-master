import { CODIGOS_ERROR, ErrorDominio, type TramoAbierto } from '@morphiqpos/contracts';
import { repoReservasEnLinea, type Transaccion } from '@morphiqpos/data';
import { abiertoEn, estaAbierto, minutoDeLaNoche } from '@morphiqpos/domain/reservas';

import type { Ajustes } from '../ajustes.ts';
import { ajustesEn } from './ajustes.ts';

/** El horario del negocio es el de sus reservas en línea: hay uno solo, y también vale para quien reserva a mano. */

type DelDia = Pick<Ajustes, 'hoy' | 'horaCambio'>;

/** A qué horas abre hoy esa sucursal. Vacío: hoy no abre. Nulo: nunca lo ha puesto, y entonces no limita nada. */
export async function abreHoy(
  tx: Transaccion,
  donde: repoReservasEnLinea.DondeSeReserva,
  { hoy, horaCambio }: DelDia,
): Promise<readonly TramoAbierto[] | null> {
  const guardado = await repoReservasEnLinea.leerAjustes(tx, donde);
  return guardado === null ? null : abiertoEn(ajustesEn(guardado.ajustes), hoy, horaCambio);
}

const reloj = (min: number): string =>
  [Math.floor(min / 60) % 24, min % 60].map((parte) => String(parte).padStart(2, '0')).join(':');

/** Truena si a esa hora de esta noche está cerrado. */
export async function exigirQueAbra(
  tx: Transaccion,
  donde: repoReservasEnLinea.DondeSeReserva,
  ajustes: DelDia,
  hora: string,
): Promise<void> {
  const abre = await abreHoy(tx, donde, ajustes);
  if (abre === null || estaAbierto(abre, minutoDeLaNoche(hora, ajustes.horaCambio))) return;
  const horas = abre.map(({ desde, hasta }) => `de ${reloj(desde)} a ${reloj(hasta)}`).join(' y ');
  throw new ErrorDominio(
    CODIGOS_ERROR.MESA_NO_DISPONIBLE,
    horas === '' ? 'Hoy el negocio no abre.' : `A las ${hora} el negocio está cerrado. Hoy abre ${horas}.`,
    { fueraDeHorario: true, hora },
  );
}
