import { CODIGOS_ERROR, ErrorDominio, type PedidoParaLlevar } from '@morphiqpos/contracts';
import type { repoCuentas } from '@morphiqpos/data';
import { cuentaAbierta } from '@morphiqpos/domain/cocina';

import { cuentaNoEncontrada } from '../mesas/apartar.ts';

/** Cómo va un pedido: lo que sigue en el fuego manda sobre lo que falta por mandar, y eso sobre lo listo. */
export function comoVa(pedido: {
  /** Comandas en el fuego. */
  readonly pendientes: number;
  readonly renglones: number;
  readonly sinMandar: number;
}): PedidoParaLlevar['estado'] {
  if (pedido.pendientes > 0) return 'en_cocina';
  return pedido.renglones === 0 || pedido.sinMandar > 0 ? 'armando' : 'listo';
}

const faltaCobrar = (estado: string) => cuentaAbierta(estado) || estado === 'parcialmente_pagada';

export function comoSePago(estadoDeLaCuenta: string): PedidoParaLlevar['pago'] {
  if (faltaCobrar(estadoDeLaCuenta)) return 'falta';
  return estadoDeLaCuenta === 'reembolsada' ? 'devuelto' : 'pagado';
}

type Cuenta = Pick<repoCuentas.CuentaApartada, 'paraLlevar' | 'estado'>;

/** Una mesa come y luego paga; quien se lleva su comida ya no regresa a pagarla. */
export function exigirQueSePuedaEntregar({ paraLlevar, estado }: Cuenta): void {
  if (paraLlevar && faltaCobrar(estado)) {
    throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, 'Falta cobrarlo antes de entregarlo.');
  }
}

export function exigirParaLlevar({ paraLlevar }: Cuenta): void {
  if (!paraLlevar) throw cuentaNoEncontrada();
}
