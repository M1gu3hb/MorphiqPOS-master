import { esRol, veConsolidado } from '@morphiqpos/contracts';

import { conPinDeGerencia, esDeGerencia, type Permiso } from '../permiso.ts';
import { sale, type TipoDeMovimiento } from './movimientos.ts';

/** Quién puede hacer qué con la caja. */

export type AccionDeCaja = 'abrir' | 'cerrar' | 'reabrir' | 'cancelar_un_cobro' | 'arreglar_terminal';

export function permisoEnLaCaja(rol: string, accion: AccionDeCaja): Permiso {
  // Reabrir pide el PIN de la dueña a todos, también a ella: el corte ya estaba firmado.
  if (accion === 'reabrir') return rol === 'cajero' || esDeGerencia(rol) ? 'con_pin' : 'no';
  // Dar por arreglado lo que cobró la terminal quita el aviso: en manos de la caja sola, taparía su propio error.
  if (accion === 'cancelar_un_cobro' || accion === 'arreglar_terminal') return conPinDeGerencia(rol);
  if (rol === 'cajero' || esDeGerencia(rol)) return 'libre';
  return accion === 'abrir' && rol === 'mesero' ? 'con_pin' : 'no';
}

/** ¿El PIN de este puesto sirve para autorizarlo? */
export function autorizaEnLaCaja(rol: string, accion: AccionDeCaja): boolean {
  return accion === 'reabrir' ? rol === 'dueno' : esDeGerencia(rol);
}

export interface PagoPorDevolver {
  readonly metodo: string;
  /** Sale de la misma caja donde entró: la de este aparato, abierta hoy. */
  readonly enSuCaja: boolean;
  readonly propinaEntregadaCentavos: bigint;
}

/** El efectivo que sigue en su caja: la cuenta lo vuelve a deber y no hay nada que revertir. */
export function seDevuelveDeUnToque({ metodo, enSuCaja, propinaEntregadaCentavos }: PagoPorDevolver): boolean {
  return metodo === 'efectivo' && enSuCaja && propinaEntregadaCentavos === 0n;
}

/**
 * Devolver un pago de una cuenta que se sigue cobrando. El efectivo que está ahí mismo, de un toque: la cuenta lo
 * vuelve a deber. Lo demás lo autoriza gerencia: la terminal hay que revertirla, y un corte ya hecho no se mueve.
 */
export function permisoParaDevolverPago(rol: string, pago: PagoPorDevolver): Permiso {
  if (rol !== 'mesero' && rol !== 'cajero' && !esDeGerencia(rol)) return 'no';
  return seDevuelveDeUnToque(pago) ? 'libre' : permisoEnLaCaja(rol, 'cancelar_un_cobro');
}

/** Quien cobró se da cuenta en seguida de que se equivocó de botón. */
const MINUTOS_PARA_CORREGIR = 10;

/**
 * Corregir cómo se anotó un pago ya cobrado. Cambia lo que el corte espera: quien lo cobró lo arregla solo un rato;
 * después, o si fue otro, con gerencia.
 */
export function permisoParaCorregirPago(
  rol: string,
  { esSuyo, hace }: { readonly esSuyo: boolean; readonly hace: number },
): Permiso {
  const permiso = conPinDeGerencia(rol);
  return permiso === 'con_pin' && esSuyo && hace <= MINUTOS_PARA_CORREGIR * 60_000 ? 'libre' : permiso;
}

/** Quién le paga a proveedores con dinero de la caja. `ambos`: la caja y el almacén. */
export const QUIENES_PAGAN = ['ambos', 'caja', 'almacen', 'gerencia'] as const;
export type QuienPaga = (typeof QUIENES_PAGAN)[number];

/** Lo que el negocio decidió sobre el dinero que sale. */
export interface ReglasDeSalida {
  /** Desde esa cantidad en el turno, lo que saca la caja lleva PIN: cero es siempre; nulo, nunca. */
  readonly retiroConPinDesde?: bigint | null;
  /** Lo que la caja ya sacó sola en su turno. */
  readonly sacadoSinPin?: bigint;
  /**
   * `ambos`: la caja paga sola, y cuenta para el mismo límite que su retiro. `caja`: cualquier cantidad, porque
   * así se decidió. Si no le toca a la caja, se le pide el PIN de gerencia.
   */
  readonly pagaProveedores?: QuienPaga;
}

export interface MovimientoHecho {
  readonly tipo: TipoDeMovimiento;
  readonly montoCentavos: bigint;
  /** El puesto de quien lo hizo. Nulo si no se sabe: cuenta como de la caja. */
  readonly rol: string | null;
  readonly conPin: boolean;
  readonly deshecho: boolean;
}

/**
 * Lo que la caja sacó sin que nadie lo autorizara y cuenta para su límite. Lo deshecho no: el dinero volvió.
 */
export function sacadoSinPin(movimientos: readonly MovimientoHecho[], pagaProveedores: QuienPaga): bigint {
  const cuenta = (tipo: TipoDeMovimiento) =>
    tipo === 'retiro' || (tipo === 'gasto' && pagaProveedores === 'ambos');
  return movimientos
    .filter((m) => cuenta(m.tipo) && !m.conPin && !m.deshecho && !esDeGerencia(m.rol ?? ''))
    .reduce((suma, m) => suma + sinSigno(m.montoCentavos), 0n);
}

const sinSigno = (monto: bigint) => (monto < 0n ? -monto : monto);

/**
 * Quién puede mover el efectivo. La caja mete dinero sola, y sola lo saca hasta el límite del turno. Lo
 * demás lleva el PIN de gerencia; sobre todo el ajuste, que cambia lo que el corte espera sin que haya pasado
 * dinero: en manos de quien cuenta el cajón, tapa su propio faltante.
 */
export function permisoParaMover(
  rol: string,
  tipo: TipoDeMovimiento,
  montoCentavos: bigint,
  { retiroConPinDesde = null, sacadoSinPin = 0n, pagaProveedores = 'gerencia' }: ReglasDeSalida = {},
): Permiso {
  if (esDeGerencia(rol)) return 'libre';
  if (rol !== 'cajero') return 'no';
  if (tipo === 'entrada_cambio' || tipo === 'deposito') return 'libre';
  if (tipo === 'gasto' && pagaProveedores === 'caja') return 'libre';
  if (tipo !== 'retiro' && (tipo !== 'gasto' || pagaProveedores !== 'ambos')) return 'con_pin';
  const enElTurno = sacadoSinPin + sinSigno(montoCentavos);
  return retiroConPinDesde !== null && enElTurno >= retiroConPinDesde ? 'con_pin' : 'libre';
}

/**
 * Deshacer una salida es que el dinero volvió, y la caja responde por él. Deshacer una entrada baja lo que el
 * corte espera: lleva PIN, igual que el ajuste.
 */
export function permisoParaDeshacer(rol: string, tipo: TipoDeMovimiento): Permiso {
  if (esDeGerencia(rol)) return 'libre';
  if (rol !== 'cajero') return 'no';
  return sale(tipo) ? 'libre' : 'con_pin';
}

/** Si el negocio cuenta a ciegas, ¿a quién no se le enseña lo que debe haber? A todos menos la dueña y la administración. */
export function cuentaACiegas(rol: string): boolean {
  return !esRol(rol) || !veConsolidado(rol);
}
