import type { EstadoDePlatillo } from './estados.ts';

/**
 * La cocina cuando la cuenta se cobra. Cobrar no apaga la cocina: lo que falta se sigue preparando y
 * sigue en su pantalla. Sólo lo que ya estaba listo se da por servido.
 */

export interface FaltaPorServir<T> {
  readonly sinPreparar: readonly T[];
  readonly listos: readonly T[];
}

/** Lo que falta por servir, para avisar antes de cobrar o de pedir la cuenta. Avisa; no lo impide. */
export function faltaPorServir<T extends { readonly estado: EstadoDePlatillo }>(
  platillos: readonly T[],
): FaltaPorServir<T> {
  return {
    sinPreparar: platillos.filter((p) => p.estado === 'pendiente' || p.estado === 'en_preparacion'),
    listos: platillos.filter((p) => p.estado === 'listo'),
  };
}

export function estadoAlCobrar(estado: EstadoDePlatillo): EstadoDePlatillo {
  return estado === 'listo' ? 'entregado' : estado;
}

/**
 * En qué queda un platillo cuando la cocina lo termina. En una mesa ya cobrada se da por servido: nadie
 * lo va a marcar. El de para llevar espera, aunque esté pagado, a que se lo entreguen al cliente.
 */
export function estadoAlTerminar(cuenta: { readonly cobrada: boolean; readonly paraLlevar: boolean }): EstadoDePlatillo {
  return cuenta.cobrada && !cuenta.paraLlevar ? 'entregado' : 'listo';
}
