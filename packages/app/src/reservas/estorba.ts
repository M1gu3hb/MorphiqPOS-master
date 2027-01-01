import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoReservasEnLinea } from '@morphiqpos/data';
import { acabaElDia, duraPara, losQueSeEnciman, minutoDeLaNoche, sumaDias } from '@morphiqpos/domain/reservas';

import type { EnServicio } from '../mesas/apartar.ts';
import { leerCasa } from './casa.ts';

/** Para qué se quiere la mesa: para esa gente, desde ahora o a su hora; o para que hoy no la use nadie. */
export type ParaQue = { readonly personas: number; readonly hora?: string } | 'nadie';

/** Truena si esa mesa la reservaron en línea para ese rato. */
export type EnLinea = (mesaId: string, para: ParaQue) => void;

/**
 * Lo reservado en línea también aparta la mesa. Quien la quiere para otra cosa toma primero el día, antes que las cuentas y
 * las mesas: así nadie la reserva en línea mientras. Un negocio que nunca ha configurado sus reservas no toma nada.
 */
export async function hoyEnLinea({ tx, ambito, ahora }: EnServicio, unaMesaId: string): Promise<EnLinea> {
  const { organizacionId } = ambito;
  const sucursalId = await repoReservasEnLinea.sucursalConReservas(tx, organizacionId, unaMesaId);
  if (sucursalId === null) return () => undefined;
  const donde = { organizacionId, sucursalId };
  const { ajustes, negocio, pared } = await leerCasa(tx, donde, ahora);
  const { hoy } = negocio;
  await repoReservasEnLinea.apartarDias(tx, sucursalId, [hoy]);
  // La de anoche que se alarga y la de mañana a primera hora también estorban.
  const apartadas = await repoReservasEnLinea.mesasApartadas(tx, donde, { desde: sumaDias(hoy, -1), hasta: sumaDias(hoy, 1), ahora });

  return (mesaId, para) => {
    const desde = para === 'nadie' || para.hora === undefined ? pared.min : minutoDeLaNoche(para.hora, negocio.horaCambio);
    const hasta = para === 'nadie' ? acabaElDia(negocio.horaCambio) : desde + duraPara(ajustes, para.personas);
    const estorba = losQueSeEnciman(apartadas, { dia: hoy, desde, hasta }).find((una) => una.mesaId === mesaId);
    if (estorba === undefined) return;
    const { reservaId, numero, hora } = estorba;
    throw new ErrorDominio(
      CODIGOS_ERROR.MESA_NO_DISPONIBLE,
      `La mesa ${String(numero)} la reservaron en línea para las ${hora}.`,
      { estado: 'reservada', enLinea: reservaId, hora },
    );
  };
}
