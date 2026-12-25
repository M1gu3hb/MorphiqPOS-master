import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import {
  fechaYHoraDelNegocio,
  horaCambioDeDia,
  zonaUsable,
  type OpcionesDelDia,
} from '../tiempo/index.ts';

/**
 * Guardar una mesa libre para alguien, esta noche, a su hora.
 *
 * La reserva y el estar fuera de servicio van aparte del estado de la mesa, que es el de su cuenta: una
 * mesa reservada está libre y además la espera alguien.
 */

export interface Reserva {
  /** El día de trabajo, `AAAA-MM-DD`: las 00:30 de esta noche son todavía de hoy. */
  readonly dia: string;
  /** «HH:MM», hora local. */
  readonly hora: string;
  readonly nombre: string;
  readonly personas: number;
}

export interface MesaDeSala {
  /** El de su cuenta: `libre`, `ocupada`, `limpieza`… */
  readonly estado: string;
  readonly capacidad: number;
  readonly reserva: Reserva | null;
  /** Por qué está fuera de servicio, o `null` si no lo está. */
  readonly fuera: string | null;
  /** Cómo se llama su sección, si está cerrada: no se da para nada nuevo. */
  readonly cerrada?: string | null;
}

/**
 * Cómo está la mesa para quien la mira: `fuera`, `reservada`, o lo que diga su cuenta. Una reserva sólo
 * aparta la mesa en su día: la de anoche que nadie canceló ya no estorba hoy.
 *
 * Pasada su hora la mesa NO se suelta sola: quien atiende decide si espera, la mueve o la cancela.
 */
export function comoEstaLaMesa(mesa: MesaDeSala, hoy: string): string {
  if (mesa.fuera !== null) return 'fuera';
  return mesa.estado === 'libre' && mesa.reserva?.dia === hoy ? 'reservada' : mesa.estado;
}

/**
 * Exige una mesa que se pueda apartar para `personas`: libre, en servicio, sin otra reserva y donde
 * quepan. Sirve para reservar, para recibir una reserva que cambia de mesa y para deshacer una
 * cancelación. Se revisa con la mesa apartada: entre verla libre y guardarla, otro aparato pudo ganar.
 *
 * Una sección cerrada no cambia lo que sus mesas ya tienen: sólo que no se dan otra vez.
 */
export function exigirMesaDisponible(mesa: MesaDeSala, personas: number, hoy: string): void {
  const como = comoEstaLaMesa(mesa, hoy);
  if (como !== 'libre') throw noDisponible(POR_QUE_NO[como] ?? 'Esa mesa ya no está libre.', como);
  if (mesa.cerrada != null) throw noDisponible(`«${mesa.cerrada}» está cerrada.`, 'cerrada');
  if (personas > mesa.capacidad) {
    throw noDisponible(`En esa mesa caben ${String(mesa.capacidad)}.`, como);
  }
}

const POR_QUE_NO: Readonly<Record<string, string>> = {
  fuera: 'Esa mesa está fuera de servicio.',
  reservada: 'Esa mesa ya está reservada.',
  limpieza: 'Esa mesa está por limpiar.',
};

function noDisponible(mensaje: string, estado: string): ErrorDominio {
  return new ErrorDominio(CODIGOS_ERROR.MESA_NO_DISPONIBLE, mensaje, { estado });
}

/** La reserva cambia de mesa y se lleva todo. Devuelve la que queda en el destino; la de origen se vacía. */
export function moverReserva(origen: MesaDeSala, destino: MesaDeSala, hoy: string): Reserva {
  if (origen.reserva === null || comoEstaLaMesa(origen, hoy) !== 'reservada') {
    throw noDisponible('Esa reserva ya no está en esa mesa.', comoEstaLaMesa(origen, hoy));
  }
  exigirMesaDisponible(destino, origen.reserva.personas, hoy);
  return origen.reserva;
}

/** Se sienta gente en una mesa libre o en una reservada; en la reservada, a quien la reservó. */
export function sePuedeSentar(mesa: MesaDeSala, hoy: string): boolean {
  return ['libre', 'reservada'].includes(comoEstaLaMesa(mesa, hoy));
}

/**
 * Cuántos minutos faltan para una hora de esta noche; negativo si ya pasó. Cuenta dentro del día de
 * trabajo: a las 23:40, para las 00:30 faltan 50 y no «ya pasó hace 23 horas». También sirve para
 * ordenar las reservas.
 */
export function minutosPara(hora: string, ahora: Date, opciones: OpcionesDelDia = {}): number {
  const cambio = horaCambioDeDia(opciones.horaCambio);
  const deAhora = fechaYHoraDelNegocio(ahora, zonaUsable(opciones.zona)).slice(11, 16);
  return minutoDeLaNoche(hora, cambio) - minutoDeLaNoche(deAhora, cambio);
}

const minutosDe = (hora: string): number => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
const UN_DIA = 24 * 60;

function minutoDeLaNoche(hora: string, cambio: string): number {
  return (minutosDe(hora) - minutosDe(cambio) + UN_DIA) % UN_DIA;
}
