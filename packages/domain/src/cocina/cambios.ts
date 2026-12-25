import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { atiendeElPiso, conPinDeGerencia, type Permiso } from '../permiso.ts';

/** Hasta cuándo se le puede cambiar algo a la orden. */

/** Los estados en que la cuenta sigue abierta. */
const ABIERTA: readonly string[] = ['borrador', 'confirmada', 'en_preparacion', 'lista', 'cuenta_solicitada'];

export function cuentaAbierta(estadoDeLaCuenta: string): boolean {
  return ABIERTA.includes(estadoDeLaCuenta);
}

/** A la que le falta dinero por cobrar: la abierta, y la que ya se empezó a pagar. A las dos se les cambia. */
export function cuentaPorCobrar(estadoDeLaCuenta: string): boolean {
  return cuentaAbierta(estadoDeLaCuenta) || estadoDeLaCuenta === 'parcialmente_pagada';
}

/**
 * `editar` es cambiar opciones, nota o cantidad; `quitar`, borrarlo como si no se hubiera pedido;
 * `cancelar`, dejar de cobrarlo; `cortesia`, servirlo sin cobrarlo.
 */
export type CambioALaOrden = 'agregar' | 'editar' | 'quitar' | 'cancelar' | 'cortesia' | 'quitar_cortesia';

export interface PlatilloEnLaOrden {
  readonly estadoDeLaCuenta: string;
  /** Se lee con la cuenta apartada: si otro aparato lo mandó un instante antes, ya está enviado. */
  readonly enviado: boolean;
  readonly esCortesia: boolean;
}

/**
 * La raya es MANDARLO. Antes, quien toma la orden lo cambia o lo quita solo. Después la cocina ya lo
 * tiene: no se edita ni se borra. Se cancela, o se vuelve cortesía: las dos bajan la cuenta y piden
 * motivo y el PIN de gerencia, si no es gerencia quien lo hace.
 *
 * La cortesía espera a que se mande porque hasta entonces el renglón puede crecer, y se regalaría lo que
 * nadie autorizó.
 */
export function permisoParaCambiar(rol: string, cambio: CambioALaOrden, platillo: PlatilloEnLaOrden): Permiso {
  const { enviado, esCortesia } = platillo;
  if (!cuentaPorCobrar(platillo.estadoDeLaCuenta)) throw yaNo('Esa cuenta ya se cerró: no se le cambia nada.');
  if (enviado && (cambio === 'editar' || cambio === 'quitar')) {
    throw yaNo('Ese platillo ya se mandó a cocina: cancélalo y pide otro.');
  }
  if (!enviado && cambio === 'cortesia') {
    throw yaNo('Ese platillo no se ha mandado y todavía puede cambiar: mándalo y luego hazlo cortesía.');
  }
  // Si no, la misma pérdida saldría dos veces: como cortesía y como cancelación.
  if (esCortesia && cambio === 'cancelar') throw yaNo('Es cortesía: quítasela antes de cancelarlo.');

  const bajaLaCuenta = cambio === 'cortesia' || (enviado && cambio === 'cancelar');
  if (bajaLaCuenta) return conPinDeGerencia(rol);
  return atiendeElPiso(rol) ? 'libre' : 'no';
}

const PARA_DESHACER = 10 * 60_000;

/** Deshacer es para lo que se acaba de tocar por error. Más tarde, la cocina ya siguió con otra cosa. */
export const seAlcanzaADeshacer = (en: Date, ahora: Date): boolean =>
  ahora.getTime() - en.getTime() <= PARA_DESHACER;

const yaNo = (mensaje: string): ErrorDominio => new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, mensaje);

/**
 * Lo que sale en el siguiente envío: lo nuevo que no «va después». Si sólo queda lo que va después, sale
 * eso: quien atiende está avisando que ya es su momento.
 */
export function porMandar<T extends { readonly enviado: boolean; readonly vaDespues: boolean }>(
  platillos: readonly T[],
): readonly T[] {
  const nuevos = platillos.filter((p) => !p.enviado);
  const deUnaVez = nuevos.filter((p) => !p.vaDespues);
  return deUnaVez.length > 0 ? deUnaVez : nuevos;
}

/**
 * A quién se le avisa que ya hay algo listo: a quien lleva la mesa —el asignado o, si no hay, quien la
 * atiende— y a quien lo mandó. A nadie más.
 */
export function aQuienAvisar(mesa: {
  readonly asignadoId: string | null;
  readonly atiendeId: string | null;
  readonly mandoId: string | null;
}): readonly string[] {
  const quienes = [mesa.asignadoId ?? mesa.atiendeId, mesa.mandoId].filter((id) => id !== null);
  return [...new Set(quienes)];
}
