import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { CERO, centavos, formatear, restar, sumar, type Centavos } from '../dinero/index.ts';

/**
 * Los pagos de una cuenta: que sumen justo lo que cuesta, y cuánto cambio se da. Un pago mixto son
 * varios renglones, cada uno con su forma de pago: el corte sólo pide billetes por lo que entró en
 * efectivo.
 */

export type MetodoDePago = 'efectivo' | 'tarjeta' | 'transferencia';

export interface PagoEntrante {
  readonly metodo: MetodoDePago;
  /** Lo que paga de la cuenta, SIN la propina. */
  readonly montoCentavos: bigint | number;
  /** La propina que se dejó con esta forma de pago. */
  readonly propinaCentavos?: bigint | number | undefined;
  /** El billete que dieron. Sólo cuenta en efectivo. */
  readonly recibidoCentavos?: bigint | number | undefined;
  readonly referencia?: string | undefined;
}

export interface PagoValidado {
  readonly metodo: MetodoDePago;
  readonly montoCentavos: Centavos;
  readonly propinaCentavos: Centavos;
  readonly recibidoCentavos: Centavos | null;
  readonly cambioCentavos: Centavos;
  readonly referencia: string | null;
}

function noCuadra(mensaje: string, detalles: Readonly<Record<string, string>> = {}): ErrorDominio {
  return new ErrorDominio(CODIGOS_ERROR.PAGO_NO_CUADRA, mensaje, detalles);
}

/**
 * Revisa los pagos contra el total de la cuenta (sin propina). Justo, no «al menos»: lo que pagaran
 * de más se quedaría en el cajón sin que nadie supiera de qué venta es. La propina va aparte y no
 * ayuda a cubrir la cuenta; sólo se le suma para saber si alcanza el billete.
 *
 * Una cuenta en ceros (todo fue cortesía) se cierra sin pagos.
 */
export function repartirPagos(
  entrantes: readonly PagoEntrante[],
  totalCentavos: bigint,
): PagoValidado[] {
  if (entrantes.length === 0 && totalCentavos !== 0n) throw noCuadra('Hace falta al menos una forma de pago.');
  const pagos = entrantes.map(validar);
  const pagado = loPagado(pagos);
  if (pagado !== totalCentavos) {
    throw noCuadra(
      pagado < totalCentavos ? 'Falta dinero para cubrir la cuenta.' : 'Los pagos pasan del total de la cuenta.',
      { totalCentavos: String(totalCentavos), pagadoCentavos: String(pagado) },
    );
  }
  return pagos;
}

/**
 * Los de quien paga sólo una parte de lo que falta. Si lo completa ya no es un abono: se cobra y la cuenta se
 * cierra, que es otra cosa.
 */
export function repartirAbono(entrantes: readonly PagoEntrante[], faltaCentavos: bigint): PagoValidado[] {
  const pagos = entrantes.map(validar);
  const pagado = loPagado(pagos);
  if (pagado <= 0n) throw noCuadra('Un abono lleva algo de la cuenta.');
  if (pagado >= faltaCentavos) {
    throw noCuadra('Eso ya cubre lo que falta: cóbralo completo.', {
      faltaCentavos: String(faltaCentavos),
      pagadoCentavos: String(pagado),
    });
  }
  return pagos;
}

const loPagado = (pagos: readonly PagoValidado[]) =>
  pagos.reduce((suma, p) => sumar(suma, p.montoCentavos), CERO);

function validar(pago: PagoEntrante): PagoValidado {
  const monto = centavos(pago.montoCentavos);
  const propina = centavos(pago.propinaCentavos ?? 0n);
  // Un renglón puede ser sólo propina: la cuenta con tarjeta y la propina en billete.
  if (monto < 0n || propina < 0n || (monto === 0n && propina === 0n)) {
    throw noCuadra('Cada forma de pago lleva algo de la cuenta o una propina, y nada en negativo.');
  }
  const recibido =
    pago.metodo === 'efectivo' && pago.recibidoCentavos !== undefined ? centavos(pago.recibidoCentavos) : null;
  const cambio = recibido === null ? CERO : restar(recibido, sumar(monto, propina));
  if (cambio < 0n) {
    throw new ErrorDominio(
      CODIGOS_ERROR.EFECTIVO_INSUFICIENTE,
      propina > 0n ? 'El efectivo no alcanza para la cuenta y la propina.' : 'El efectivo no alcanza.',
      { faltanCentavos: String(-cambio) },
    );
  }
  return {
    metodo: pago.metodo,
    montoCentavos: monto,
    propinaCentavos: propina,
    recibidoCentavos: recibido,
    cambioCentavos: cambio,
    referencia: pago.referencia ?? null,
  };
}

/**
 * El total que la pantalla enseñó tiene que ser el del servidor. Si no, no se cobra y se devuelve el
 * bueno: ya le dijeron un número al cliente, y cobrarle otro sin avisar es peor que volver a preguntar.
 */
export function exigirTotalVigente(totalServidor: bigint, totalEsperado: bigint | number): void {
  if (centavos(totalEsperado) === totalServidor) return;
  throw new ErrorDominio(
    CODIGOS_ERROR.TOTAL_DESACTUALIZADO,
    'El total cambió desde que se mostró en la pantalla. Revísalo con el cliente.',
    { totalCentavos: String(totalServidor) },
  );
}

/**
 * El candado al cerrar: una cuenta queda pagada sólo si lo que se pagó es justo su total. Aunque las partes
 * estuvieran mal repartidas, aquí se detiene.
 */
export function exigirCuentaCubierta(totalCentavos: bigint, pagadoCentavos: bigint): void {
  if (pagadoCentavos === totalCentavos) return;
  const falta = totalCentavos - pagadoCentavos;
  const cuanto = formatear(centavos(falta < 0n ? -falta : falta), 'MXN');
  throw noCuadra(
    `Con esto la cuenta no queda completa: ${falta < 0n ? 'sobran' : 'faltan'} ${cuanto}. Vuelve a dividirla y cóbrala.`,
    { totalCentavos: String(totalCentavos), pagadoCentavos: String(pagadoCentavos) },
  );
}
