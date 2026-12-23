import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { absoluto, centavos, negar, sumar, type Centavos } from '../dinero/index.ts';
import { exigirMotivo } from '../motivo.ts';

/**
 * El efectivo que entra o sale del cajón sin ser una venta. Lo cobrado NO se anota aquí: sale de los
 * pagos. Si cada cobro dejara además su movimiento, bastaría que uno de los dos fallara para que el
 * corte mintiera.
 */

/** Hacia dónde va cada uno. El ajuste es el único que puede ir en los dos sentidos. */
const SENTIDO = {
  /** Sale y sigue siendo del negocio: a la caja fuerte, al banco. */
  retiro: 'sale',
  /** Sale y se gasta: un proveedor, el hielo. */
  gasto: 'sale',
  /** Sale y nunca fue del negocio: la propina que se le entrega al equipo. */
  propina_entregada: 'sale',
  /** Entra: reponer el fondo, un anticipo. */
  deposito: 'entra',
  /** Entra para dar cambio. No es venta: es fondo. */
  entrada_cambio: 'entra',
  /** Corrige lo que el corte espera. */
  ajuste: 'los_dos',
} as const;

export type TipoDeMovimiento = keyof typeof SENTIDO;

export const TIPOS_DE_MOVIMIENTO = Object.keys(SENTIDO) as readonly TipoDeMovimiento[];

export interface MovimientoDeCaja {
  readonly tipo: TipoDeMovimiento;
  /** Con signo: lo que entra, positivo; lo que sale, negativo. Así el corte sólo suma. */
  readonly montoCentavos: Centavos;
  readonly motivo: string;
}

export interface MovimientoPedido {
  readonly tipo: string;
  readonly montoCentavos: bigint | number;
  readonly motivo: string;
}

/** ¿Es dinero que sale siempre? El ajuste no: puede ir en los dos sentidos. */
export function sale(tipo: TipoDeMovimiento): boolean {
  return SENTIDO[tipo] === 'sale';
}

const LETRAS_MINIMAS = 3;
/** El retiro es la salida que más fácil esconde un faltante: «gas» no dice a dónde fue. */
const LETRAS_MINIMAS_DEL_RETIRO = 5;

function esTipoDeMovimiento(tipo: string): tipo is TipoDeMovimiento {
  return Object.hasOwn(SENTIDO, tipo);
}

/**
 * Revisa un movimiento y le pone su signo, que depende del tipo y no de quien lo teclea.
 * `enCajonCentavos` es lo que debería haber en ese momento: no puede salir más.
 */
export function prepararMovimiento(pedido: MovimientoPedido, enCajonCentavos: bigint): MovimientoDeCaja {
  const { tipo } = pedido;
  if (!esTipoDeMovimiento(tipo)) {
    throw new ErrorDominio(CODIGOS_ERROR.MOVIMIENTO_NO_PERMITIDO, 'Ese movimiento no existe en la caja.', { tipo });
  }
  const pedidos = centavos(pedido.montoCentavos);
  if (pedidos === 0n) throw new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, 'Di cuánto entra o cuánto sale.');
  const sentido = SENTIDO[tipo];
  const montoCentavos =
    sentido === 'los_dos' ? pedidos : sentido === 'entra' ? absoluto(pedidos) : negar(absoluto(pedidos));

  const letras = tipo === 'retiro' ? LETRAS_MINIMAS_DEL_RETIRO : LETRAS_MINIMAS;
  const motivo = exigirMotivo(
    pedido.motivo,
    `Escribe de qué es ese dinero: al menos ${String(letras)} letras.`,
    letras,
  );
  exigirEfectivo(-montoCentavos, enCajonCentavos);
  return { tipo, montoCentavos, motivo };
}

/** No puede salir del cajón más de lo que debería haber. No dice cuánto: quien la cuenta a ciegas no lo ve. */
export function exigirEfectivo(saleCentavos: bigint, enCajonCentavos: bigint): void {
  if (saleCentavos <= 0n || saleCentavos <= enCajonCentavos) return;
  throw new ErrorDominio(
    CODIGOS_ERROR.EFECTIVO_INSUFICIENTE,
    'En el cajón no debería haber tanto efectivo.',
    { saleCentavos: String(saleCentavos) },
  );
}

/**
 * Deshacer un movimiento es anotar el contrario, no borrarlo: el corte enseña los dos y suman cero.
 * Una sola vez, y lo que ya deshace a otro no se deshace.
 */
export function deshacerMovimiento(
  movimiento: MovimientoDeCaja & { readonly deshaceA: string | null },
  yaDeshecho: boolean,
  enCajonCentavos: bigint,
): MovimientoDeCaja {
  if (yaDeshecho || movimiento.deshaceA !== null) {
    throw new ErrorDominio(CODIGOS_ERROR.MOVIMIENTO_NO_PERMITIDO, 'Ese movimiento ya se deshizo.');
  }
  exigirEfectivo(movimiento.montoCentavos, enCajonCentavos);
  return {
    tipo: 'ajuste',
    montoCentavos: negar(movimiento.montoCentavos),
    motivo: `Se deshizo: ${movimiento.motivo}`,
  };
}

export interface PropinaPorEntregar {
  /** La propina cobrada y no cancelada, de cualquier forma de pago y de cualquier día. */
  readonly cobradaCentavos: bigint;
  /** La que ya se entregó, en positivo. */
  readonly entregadaCentavos: bigint;
}

/**
 * Entregar propina del cajón. También la de tarjeta sale en billetes: lo que se entrega no depende de
 * cómo se cobró. Nunca más de lo que se debe: sería un préstamo, y no se anota como propina.
 */
export function prepararEntregaDePropina(
  montoCentavos: bigint | number,
  propina: PropinaPorEntregar,
  enCajonCentavos: bigint,
  /** Sin esto, no se dijo. */
  aQuien?: string,
): MovimientoDeCaja {
  const pendiente = propina.cobradaCentavos - propina.entregadaCentavos;
  const monto = centavos(montoCentavos);
  if (monto <= 0n || monto > pendiente) {
    throw new ErrorDominio(
      CODIGOS_ERROR.LIQUIDACION_INVALIDA,
      monto <= 0n ? 'Di cuánta propina se entrega.' : 'No se debe tanta propina.',
      { pendienteCentavos: String(pendiente), montoCentavos: String(monto) },
    );
  }
  return prepararMovimiento(
    {
      tipo: 'propina_entregada',
      montoCentavos: monto,
      motivo: aQuien === undefined ? 'Propina entregada' : `Propina de ${aQuien}`,
    },
    enCajonCentavos,
  );
}

/** Lo que suman, con su signo. */
export function sumarMovimientos(movimientos: readonly MovimientoDeCaja[]): Centavos {
  return sumar(...movimientos.map((m) => m.montoCentavos));
}
