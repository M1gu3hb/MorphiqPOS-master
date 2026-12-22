import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { avisoDeCajaPendiente, cajaPendienteDeCorte, diaDeTrabajo, type OpcionesDelDia } from '../tiempo/index.ts';

/** Qué se puede hacer con una caja según esté abierta, cerrada o abierta desde otro día. */

export interface CajaDelTurno {
  readonly nombre: string;
  readonly abiertaEn: Date;
  /** `null` mientras sigue abierta. */
  readonly cerradaEn: Date | null;
}

/** Para mover su efectivo o hacer su corte basta con que esté abierta, aunque sea de otro día. */
export function exigirCajaAbierta(caja: CajaDelTurno | null): CajaDelTurno {
  if (caja === null) throw new ErrorDominio(CODIGOS_ERROR.CAJA_CERRADA, 'Primero abre la caja.');
  if (caja.cerradaEn !== null) {
    throw new ErrorDominio(CODIGOS_ERROR.CAJA_CERRADA, `«${caja.nombre}» ya se cerró.`);
  }
  return caja;
}

/**
 * Para cobrar, o para cancelar un cobro, además tiene que ser de hoy: si no, las ventas de hoy se
 * sumarían al corte de otro día.
 */
export function exigirCajaDeHoy(
  caja: CajaDelTurno | null,
  ahora: Date,
  opciones: OpcionesDelDia = {},
): CajaDelTurno {
  const abierta = exigirCajaAbierta(caja);
  if (!cajaPendienteDeCorte(abierta.abiertaEn, ahora, opciones)) return abierta;
  const dia = diaDeTrabajo(abierta.abiertaEn, opciones) ?? '';
  throw new ErrorDominio(CODIGOS_ERROR.CAJA_PENDIENTE_DE_CORTE, avisoDeCajaPendiente(abierta.nombre, dia), { dia });
}
