import type { AjustesDeReservas, MapaDeReservas, PlanoDeReservas } from '@morphiqpos/contracts';
import { repoReservasEnLinea, repoSalon, type Transaccion } from '@morphiqpos/data';
import {
  acabaElDia,
  duraPara,
  instanteDe,
  losQueSeEnciman,
  minutoDeLaNoche,
  paredDe,
  sumaDias,
  type Consulta,
  type HoraDePared,
  type Ocupa,
} from '@morphiqpos/domain/reservas';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { acomodoVigente, comoSalon } from '../mapa/acomodo.ts';
import { ajustesEn } from './ajustes.ts';

/** La sucursal vista por las reservas: cómo trabaja, sus mesas, y todo lo que ya las ocupa. */

const CUARTO = 15;
/** Para las mesas que no están en ninguna sección. */
export const SIN_ZONA = 'sin-zona';
export const zonaGuardada = (zona: string): string | null => (zona === SIN_ZONA ? null : zona);

export interface Casa {
  readonly donde: repoReservasEnLinea.DondeSeReserva;
  readonly estado: repoReservasEnLinea.AjustesGuardados['estado'];
  readonly publicadaEn: Date | null;
  readonly version: number;
  readonly ajustes: AjustesDeReservas;
  readonly negocio: Ajustes;
  readonly ahora: Date;
  readonly pared: HoraDePared;
}

export async function leerCasa(tx: Transaccion, donde: repoReservasEnLinea.DondeSeReserva, ahora: Date): Promise<Casa> {
  const negocio = await leerAjustes(tx, donde.organizacionId, ahora);
  const guardado = await repoReservasEnLinea.leerAjustes(tx, donde);
  return {
    donde,
    estado: guardado?.estado ?? 'apagada',
    publicadaEn: guardado?.publicadaEn ?? null,
    version: guardado?.version ?? 0,
    ajustes: ajustesEn(guardado?.ajustes),
    negocio,
    ahora,
    pared: paredDe(ahora, negocio),
  };
}

export async function leerPlano(tx: Transaccion, { donde, negocio }: Casa): Promise<PlanoDeReservas> {
  const { zonas, mesas } = await repoSalon.leerSalon(tx, donde.organizacionId, donde.sucursalId, negocio.hoy);
  const sueltas = mesas.some(({ zonaId }) => zonaId === null);
  return {
    zonas: [...zonas.map(({ id, nombre, pisoId }) => ({ id, nombre, pisoId })), ...(sueltas ? [{ id: SIN_ZONA, nombre: '', pisoId: null }] : [])],
    mesas: mesas.map((mesa) => ({
      id: mesa.id,
      nombre: mesa.nombre ?? String(mesa.numero),
      zona: mesa.zonaId ?? SIN_ZONA,
      forma: acomodoVigente(mesa, mesa.acomodo)?.banco === true ? 'banco' : mesa.forma,
      sillas: mesa.capacidad,
    })),
  };
}

/** El mismo salón, para dibujarlo: dónde está cada mesa y nada de lo que pasa en ella. */
export async function leerMapa(tx: Transaccion, { donde, negocio }: Casa): Promise<MapaDeReservas> {
  const { pisos, zonas, mesas } = comoSalon(await repoSalon.leerSalon(tx, donde.organizacionId, donde.sucursalId, negocio.hoy));
  return {
    pisos: pisos.map(({ id, nombre, orden }) => ({ id, nombre, orden })),
    zonas: zonas.map(({ id, nombre, pisoId }) => ({ id, nombre, pisoId })),
    mesas: mesas.map(({ id, numero, zonaId, capacidad, forma, tamano, x, y, acomodo }) => ({ id, numero, zonaId, capacidad, forma, tamano, x, y, acomodo })),
  };
}

interface Cuales {
  readonly desde: string;
  readonly hasta: string;
  /** La que se está cambiando: su propio lugar cuenta como libre. */
  readonly menos?: string | null;
  /** Sin contar lo de este momento: a quien está sentado, ni la sección que se cerró. La mesa ya era suya. */
  readonly sinGente?: boolean;
}

/**
 * Todo lo que estorba esos días: lo apartado en línea, lo que apuntó el equipo, las mesas con gente y las que no sirven. Con el de
 * antes y el de después: lo que se alarga de un día al otro también estorba.
 */
export async function leerOcupado(tx: Transaccion, casa: Casa, plano: PlanoDeReservas, cuales: Cuales): Promise<readonly Ocupa[]> {
  const { donde, ahora } = casa;
  const { menos = null, sinGente = false } = cuales;
  const [desde, hasta] = [sumaDias(cuales.desde, -1), sumaDias(cuales.hasta, 1)];
  const [enLinea, deLaCasa] = [
    await repoReservasEnLinea.ocupadoEnLinea(tx, donde, { desde, hasta, ahora, menos }),
    await repoReservasEnLinea.estorbosDeLaCasa(tx, donde, { desde, hasta }),
  ];
  return [
    ...enLinea.map((una) => ({ ...una, enLinea: true })),
    ...deLaCasa.filter(({ que }) => !sinGente || (que !== 'gente' && que !== 'cerrada')).flatMap((una) => comoOcupa(casa, plano, una, { desde, hasta })),
  ];
}

function comoOcupa(
  { ajustes, negocio, ahora, pared }: Casa,
  plano: PlanoDeReservas,
  { mesaId, que, dia, hora, desde, personas }: repoReservasEnLinea.EstorbaEnLaCasa,
  dias: { readonly desde: string; readonly hasta: string },
): readonly Ocupa[] {
  const base = { mesaId, personas, enLinea: false };
  if (que === 'fuera' || que === 'cerrada') {
    // Nadie sabe cuándo vuelve a servir: mientras, hoy no se da.
    return [{ ...base, dia: pared.dia, desde: 0, hasta: acabaElDia(negocio.horaCambio) }];
  }
  // Las que apuntó el equipo no dicen cuánto duran: lo que dure una mesa de ese tamaño.
  const dura = duraPara(ajustes, Math.max(personas, plano.mesas.find(({ id }) => id === mesaId)?.sillas ?? 1));
  if (que === 'reserva' && dia !== null && hora !== null) {
    const min = minutoDeLaNoche(hora, negocio.horaCambio);
    return dia < dias.desde || dia > dias.hasta ? [] : [{ ...base, dia, desde: min, hasta: min + dura }];
  }
  // Con gente: por lo que dura, y mientras siga abierta nunca se da para la hora siguiente.
  const llegaron = paredDe(desde ?? ahora, negocio);
  const empezo = llegaron.dia === pared.dia ? llegaron.min : 0;
  return [{ ...base, dia: pared.dia, desde: empezo, hasta: Math.max(empezo + dura, pared.min + 60) }];
}

/** ¿Está libre esa mesa todo ese rato, sin contar a ésta? */
export async function mesaLibre(
  tx: Transaccion,
  casa: Casa,
  { id: menos, dia, min, hasta }: Pick<repoReservasEnLinea.ReservaGuardada, 'id' | 'dia' | 'min' | 'hasta'>,
  mesaId: string,
  sinGente = false,
): Promise<boolean> {
  const ocupa = await leerOcupado(tx, casa, await leerPlano(tx, casa), { desde: dia, hasta: dia, menos, sinGente });
  return !losQueSeEnciman(ocupa, { dia, desde: min, hasta }).some((una) => una.mesaId === mesaId);
}

export async function consultaDe(tx: Transaccion, casa: Casa, personas: number, cuales: Cuales): Promise<Consulta> {
  const plano = await leerPlano(tx, casa);
  const ocupa = await leerOcupado(tx, casa, plano, cuales);
  return { ajustes: casa.ajustes, plano, ocupa, personas, ahora: casa.pared, zona: casa.negocio.zona };
}

/** De qué hora a qué hora es la suya. */
export function horarioDe({ ajustes, negocio }: Casa, { dia, min }: HoraDePared, personas: number) {
  return { dia, min, hasta: min + Math.ceil(duraPara(ajustes, personas) / CUARTO) * CUARTO, inicia: instanteDe({ dia, min }, negocio.zona) };
}
