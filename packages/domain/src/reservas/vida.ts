import type { AjustesDeReservas, DineroDeReserva, EstadoDeReserva, PideDeReserva, PorRevisarDeReserva } from '@morphiqpos/contracts';

import { instanteDe, type HoraDePared } from './reloj.ts';
import { TOPES_RESERVA } from './topes.ts';

/** Cómo va una reserva: si sigue viva, hasta cuándo se le espera, qué se le puede hacer y dónde está su dinero. */

const HORA = 3_600_000;

export interface ReservaEnCurso extends HoraDePared {
  readonly estado: EstadoDeReserva;
  /** Hasta cuándo se guarda la mesa si falta contestar o pagar. */
  readonly vence: Date | null;
  readonly pide: PideDeReserva;
  /** Lo que se le dijo ese día. Si el negocio lo cambia, a ésta no. */
  readonly cancela: AjustesDeReservas['cancela'];
  readonly cambios: number;
}

/** Lo que falta contestar o pagar se vence solo: se ve al leer, nadie tiene que barrer. */
export const estadoDe = ({ estado, vence }: Pick<ReservaEnCurso, 'estado' | 'vence'>, ahora: Date): EstadoDeReserva =>
  vence !== null && vence <= ahora ? 'vencida' : estado;

const VIVAS: readonly EstadoDeReserva[] = ['por-pagar', 'por-contestar', 'confirmada', 'sentada'];
export const estaViva = (reserva: Pick<ReservaEnCurso, 'estado' | 'vence'>, ahora: Date): boolean =>
  VIVAS.includes(estadoDe(reserva, ahora));

/** Hasta cuándo se espera a que contesten o paguen: su plazo, y nunca pegado a la hora de llegar. */
export function plazo(hora: HoraDePared, zona: string, ahora: Date, cuanto: number): Date {
  const aMasTardar = instanteDe(hora, zona).getTime() - TOPES_RESERVA.aTiempo;
  return new Date(Math.max(ahora.getTime() + TOPES_RESERVA.apartado, Math.min(ahora.getTime() + cuanto, aMasTardar)));
}

/** Cómo queda recién apartada o cambiada, según lo que falte. `pagada`: ya dejó lo que se le pide. */
export function comoQueda(
  pide: PideDeReserva,
  hora: HoraDePared,
  { zona, ahora, pagada = false }: { readonly zona: string; readonly ahora: Date; readonly pagada?: boolean },
): Pick<ReservaEnCurso, 'estado' | 'vence'> {
  if (pide.revisa) return { estado: 'por-contestar', vence: plazo(hora, zona, ahora, TOPES_RESERVA.contestar) };
  if (pide.cobro !== 'nada' && !pagada) {
    return { estado: 'por-pagar', vence: new Date(ahora.getTime() + TOPES_RESERVA.apartado) };
  }
  return { estado: 'confirmada', vence: null };
}

/** Hasta cuándo se cancela gratis. Nulo: siempre. */
export function cancelaGratisHasta(reserva: ReservaEnCurso, zona: string): Date | null {
  const { cancela, pide } = reserva;
  if (!cancela.cobra || pide.cobro === 'nada') return null;
  return new Date(instanteDe(reserva, zona).getTime() - cancela.horas * HORA);
}

/** `por-…`: ya se pidió y falta que el proveedor conteste. `raro`: llegó otro monto. `atorado`: el proveedor dijo que no. */
export type EstadoDePago =
  | 'abierto' | 'cerrado' | 'no-paso' | 'pagado' | 'guardada' | 'suelta' | 'por-devolver' | 'devuelto' | 'por-cobrar' | 'cobrado'
  | 'raro' | 'atorado';

export interface PagoDeReserva {
  readonly estado: EstadoDePago;
  readonly centavos: number;
  /** Lo que no se pudo hacer, para volver a intentarlo. */
  readonly falta: 'devolver' | 'cobrar' | null;
}

export interface CuentaDeReserva {
  readonly pagado: number;
  readonly devuelto: number;
  /** Lo que sigue aquí. */
  readonly neto: number;
  readonly garantizada: boolean;
  /** Ya dejó lo que se le pidió. */
  readonly cubierta: boolean;
  readonly dinero: DineroDeReserva;
}

/** Todo sale de sus pagos, uno por uno: nada se anota dos veces. */
export function cuentaDe(pide: PideDeReserva, pagos: readonly PagoDeReserva[]): CuentaDeReserva {
  const suma = (sirve: (pago: PagoDeReserva) => boolean) =>
    pagos.filter(sirve).reduce((total, { centavos }) => total + centavos, 0);
  const hay = (...estados: readonly EstadoDePago[]) => pagos.some(({ estado }) => estados.includes(estado));
  const neto = suma(({ estado }) => estado === 'pagado' || estado === 'cobrado');
  const garantizada = hay('guardada', 'por-cobrar');
  const entro = ({ estado, falta }: PagoDeReserva) =>
    ['pagado', 'por-devolver', 'devuelto', 'cobrado'].includes(estado) || (estado === 'atorado' && falta === 'devolver');
  return {
    pagado: suma(entro),
    devuelto: suma(({ estado }) => estado === 'devuelto'),
    neto,
    garantizada,
    cubierta: pide.cobro === 'nada' || neto >= pide.total || (pide.cobro === 'garantia' && garantizada),
    dinero: hay('raro', 'atorado') ? 'por-revisar' : hay('por-devolver', 'por-cobrar') ? 'en-camino' : 'bien',
  };
}

type SuDinero = Pick<ReservaEnCurso, 'estado' | 'vence' | 'pide'> & { readonly pagos: readonly PagoDeReserva[] };

/** Cómo va hoy, y qué tiene que ver una persona: también lo que se quedó en una que nadie contestó. */
export function cuentaHoy(reserva: SuDinero, ahora: Date): CuentaDeReserva & { readonly revisa: PorRevisarDeReserva | null } {
  const { pide, pagos } = reserva;
  const cuenta = cuentaDe(pide, pagos);
  const los = (cual: EstadoDePago, que: PorRevisarDeReserva['que']): PorRevisarDeReserva | null => {
    const suyos = pagos.filter(({ estado }) => estado === cual);
    return suyos.length === 0 ? null : { que, monto: suyos.reduce((total, { centavos }) => total + centavos, 0) };
  };
  const vencida = estadoDe(reserva, ahora) === 'vencida';
  const revisa = los('atorado', 'no-salio') ?? los('raro', 'otro-monto') ?? (vencida ? los('pagado', 'nadie-contesto') : null);
  return { ...cuenta, revisa, dinero: revisa === null ? cuenta.dinero : 'por-revisar' };
}

/** Pagó, ya pasó su día y nadie ha dicho si llegó. Lo ve el restaurante, no quien reservó. */
export const nadieDijoSiLlego = ({ estado, dia }: Pick<ReservaEnCurso, 'estado' | 'dia'>, neto: number, hoy: string): boolean =>
  neto > 0 && estado === 'confirmada' && dia < hoy;

export interface LoQueSePuede {
  readonly cambiar: boolean;
  readonly cancelar: boolean;
  readonly pagar: boolean;
}

/**
 * Lo que puede hacer quien reservó. A quien se bloqueó sólo le queda cancelar. Con su dinero dentro, la que ya se confirmó no
 * vuelve a esperar respuesta: si todas las contesta el restaurante, cambiarla se arregla hablando.
 */
export function quePuede(
  reserva: ReservaEnCurso,
  { neto, garantizada }: Pick<CuentaDeReserva, 'neto' | 'garantizada'>,
  { zona, ahora, bloqueado, siempreSeRevisa }: {
    readonly zona: string;
    readonly ahora: Date;
    readonly bloqueado: boolean;
    readonly siempreSeRevisa: boolean;
  },
): LoQueSePuede {
  const estado = estadoDe(reserva, ahora);
  const falta = instanteDe(reserva, zona) > ahora;
  const gratis = cancelaGratisHasta(reserva, zona);
  const sinPerder = (neto === 0 && !garantizada) || (!siempreSeRevisa && (gratis === null || ahora <= gratis));
  const enPie = estado === 'confirmada' || estado === 'por-contestar';
  return {
    cambiar: falta && !bloqueado && enPie && reserva.cambios < TOPES_RESERVA.cambiosPorReserva && sinPerder,
    cancelar: falta && (enPie || estado === 'por-pagar'),
    pagar: estado === 'por-pagar',
  };
}
