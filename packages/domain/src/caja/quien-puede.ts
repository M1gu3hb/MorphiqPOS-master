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

/** Quién le paga a proveedores con dinero de la caja. `ambos`: la caja y el almacén. */
export const QUIENES_PAGAN = ['ambos', 'caja', 'almacen', 'gerencia'] as const;
export type QuienPaga = (typeof QUIENES_PAGAN)[number];

/** Lo que el negocio decidió sobre el dinero que sale. */
export interface ReglasDeSalida {
  /** Desde esa cantidad, el retiro de la caja lleva PIN: cero es siempre; nulo, nunca. */
  readonly retiroConPinDesde?: bigint | null;
  /** Si no le toca a la caja, se le pide el PIN de gerencia. */
  readonly pagaProveedores?: QuienPaga;
}

/**
 * Quién puede mover el efectivo. La caja hace sola su retiro y mete cambio. Lo demás lleva el PIN de
 * gerencia; sobre todo el ajuste, que cambia lo que el corte espera sin que haya pasado dinero: en
 * manos de quien cuenta el cajón, tapa su propio faltante.
 */
export function permisoParaMover(
  rol: string,
  tipo: TipoDeMovimiento,
  montoCentavos: bigint,
  { retiroConPinDesde = null, pagaProveedores = 'gerencia' }: ReglasDeSalida = {},
): Permiso {
  if (esDeGerencia(rol)) return 'libre';
  if (rol !== 'cajero') return 'no';
  if (tipo === 'entrada_cambio') return 'libre';
  if (tipo === 'gasto') {
    return pagaProveedores === 'caja' || pagaProveedores === 'ambos' ? 'libre' : 'con_pin';
  }
  if (tipo !== 'retiro') return 'con_pin';
  const monto = montoCentavos < 0n ? -montoCentavos : montoCentavos;
  return retiroConPinDesde !== null && monto >= retiroConPinDesde ? 'con_pin' : 'libre';
}
