import type { PlatilloEnCarta } from '@morphiqpos/contracts';
import { repoReservasEnLinea } from '@morphiqpos/data';
import { aMinutos } from '@morphiqpos/domain/reservas';

import { verCartaParaEditar } from '../../carta/ver.ts';
import { verPrograma } from '../../fidelidad/programa.ts';
import { ajustesEn } from '../../reservas/ajustes.ts';
import { verReporte } from '../../ventas/reporte.ts';
import { ABRE_LA_CAJA } from '../viva/dia.ts';
import { losDias, type Calendario } from './calendario.ts';
import { pasoDe } from './gente.ts';
import { ABRE, CIERRA, RESERVAS, SE_ACABO } from './negocio-inventado.ts';
import type { Taller } from './taller.ts';

/**
 * Lo que la expo necesita y es fácil de perder, leído de lo que quedó guardado: con el negocio cerrado, un aparato que nadie toca
 * se duerme y deja de enseñar cambios; y un premio que no es de la carta no se puede dar. Una línea, para verla al final.
 */
export async function comoQuedo({ negocio, hecho, lee, ve }: Taller, calendario: Calendario, ahora: Date): Promise<{ readonly dice: string; readonly bien: boolean }> {
  const guardados = await lee((tx) => repoReservasEnLinea.leerAjustes(tx, { organizacionId: negocio.id, sucursalId: negocio.sucursalId }));
  const puestas = RESERVAS.filter((una) => hecho(pasoDe(una)));
  const faltas = guardados === null ? ['no tiene horario'] : [...loQueFallaDelHorario(ajustesEn(guardados.ajustes), negocio.ajustes.hoy, puestas.map(({ hora }) => hora))];
  if (puestas.length < RESERVAS.length) faltas.push(`hay ${String(puestas.length)} de ${String(RESERVAS.length)} reservas (las demás no se pudieron, o ya pasó su hora)`);
  const sinVentas = losDias(calendario.desde, negocio.ajustes.hoy).filter((dia) => calendario.a(dia, ABRE_LA_CAJA) <= ahora && !hecho(`abrir:principal:${dia}`));
  if (sinVentas.length > 0) faltas.push(`se quedaron sin ventas ${sinVentas.join(', ')}, porque su caja ya estaba abierta`);
  const mira = { quien: negocio.equipo.gerente, en: ahora };
  const { programa } = await ve(verPrograma, {}, mira);
  const carta = (await ve(verCartaParaEditar, {}, mira)).secciones.flatMap(({ platillos }) => platillos);
  faltas.push(...loQueFallaDeLosPremios(programa[programa.como].premios.map(({ nombre }) => nombre), carta));
  const bien = faltas.length === 0;
  const dice = bien
    ? `Bien: abre de 7:00 a 2:00 los siete días, sin días cerrados, y sus ${String(puestas.length)} reservas caben en ese horario. Los premios de la tarjeta son platillos que sí hay.`
    : `FALTA: ${faltas.join('; ')}.`;
  return { dice, bien };
}

/** Lo que dice El día de hoy contra ayer a esta hora, en por ciento. Nulo si todavía no hay con qué comparar. */
export async function cuantoVaHoy({ negocio, ve }: Taller, ahora: Date): Promise<number | null> {
  const { hoy } = negocio.ajustes;
  const { dias, horas } = await ve(verReporte, { desde: hoy, hasta: hoy, con: 'horas' }, { quien: negocio.equipo.gerente, en: ahora });
  const antes = horas?.antesAEstaHoraCentavos ?? 0;
  if (antes <= 0) return null;
  const lleva = dias.reduce((suma, { ventaCentavos }) => suma + ventaCentavos, 0);
  return Math.round((lleva / antes - 1) * 1000) / 10;
}

/** Un premio se da con el platillo que se llama igual: que esté en la carta, se venda en caja y no se haya acabado. */
export function loQueFallaDeLosPremios(premios: readonly string[], carta: readonly PlatilloEnCarta[]): readonly string[] {
  return [...new Set(premios)].flatMap((nombre) => {
    const suyo = carta.find((uno) => uno.nombre === nombre);
    if (suyo === undefined) return [`el premio «${nombre}» no es un platillo de la carta`];
    if (!suyo.seVe.puntoDeVenta) return [`el premio «${nombre}» no se vende en el punto de venta`];
    if (suyo.agotado || nombre === SE_ACABO.platillo) return [`el premio «${nombre}» se acabó`];
    return suyo.alcanzaPara === 0 ? [`para el premio «${nombre}» no alcanza lo que hay en el almacén`] : [];
  });
}

type Horario = Pick<ReturnType<typeof ajustesEn>, 'semana' | 'cerrados'>;

/** `horas`: las de las reservas que ya están. */
export function loQueFallaDelHorario({ semana, cerrados }: Horario, hoy: string, horas: readonly string[]): readonly string[] {
  const cortos = semana.filter((dia) => !dia.some(({ desde, hasta }) => desde <= ABRE && hasta >= CIERRA)).length;
  const faltan = cerrados.filter((dia) => dia >= hoy);
  const fuera = horas.filter((hora) => !semana.every((dia) => dia.some(({ desde, hasta }) => desde <= aMinutos(hora) && aMinutos(hora) < hasta)));
  return [
    ...(cortos > 0 ? [`${String(cortos)} días no abren de 7:00 a 2:00, y fuera de horario los aparatos se duermen`] : []),
    ...(faltan.length > 0 ? [`tiene marcados como cerrados ${faltan.join(', ')}`] : []),
    ...(fuera.length > 0 ? [`hay reservas fuera del horario, a las ${fuera.join(', ')}`] : []),
  ];
}
