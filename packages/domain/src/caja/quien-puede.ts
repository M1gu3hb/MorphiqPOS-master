import { conPinDeGerencia, esDeGerencia, type Permiso } from '../permiso.ts';
import type { TipoDeMovimiento } from './movimientos.ts';

/** Quién puede hacer qué con la caja. */

export type AccionDeCaja = 'abrir' | 'cerrar' | 'reabrir' | 'cancelar_un_cobro';

export function permisoEnLaCaja(rol: string, accion: AccionDeCaja): Permiso {
  // Reabrir pide el PIN de la dueña a todos, también a ella: el corte ya estaba firmado.
  if (accion === 'reabrir') return rol === 'cajero' || esDeGerencia(rol) ? 'con_pin' : 'no';
  if (accion === 'cancelar_un_cobro') return conPinDeGerencia(rol);
  if (rol === 'cajero' || esDeGerencia(rol)) return 'libre';
  return accion === 'abrir' && rol === 'mesero' ? 'con_pin' : 'no';
}

/** ¿El PIN de este puesto sirve para autorizarlo? */
export function autorizaEnLaCaja(rol: string, accion: AccionDeCaja): boolean {
  return accion === 'reabrir' ? rol === 'dueno' : esDeGerencia(rol);
}

/**
 * Quién puede mover el efectivo. La caja hace sola su retiro y mete cambio. Lo demás lleva el PIN de
 * gerencia; sobre todo el ajuste, que cambia lo que el corte espera sin que haya pasado dinero: en
 * manos de quien cuenta el cajón, tapa su propio faltante.
 *
 * `pinDesdeCentavos`: arriba de ese monto, también el retiro de la caja lleva PIN. `null` si el negocio
 * no puso límite, que es lo de fábrica.
 */
export function permisoParaMover(
  rol: string,
  tipo: TipoDeMovimiento,
  montoCentavos: bigint,
  pinDesdeCentavos: bigint | null = null,
): Permiso {
  if (esDeGerencia(rol)) return 'libre';
  if (rol !== 'cajero') return 'no';
  if (tipo === 'entrada_cambio') return 'libre';
  if (tipo !== 'retiro') return 'con_pin';
  const monto = montoCentavos < 0n ? -montoCentavos : montoCentavos;
  return pinDesdeCentavos !== null && monto > pinDesdeCentavos ? 'con_pin' : 'libre';
}
