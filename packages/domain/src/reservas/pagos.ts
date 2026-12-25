import type { EstadoDePago, PagoDeReserva } from './vida.ts';

/**
 * En qué queda cada pago de una reserva. Sólo confirma lo que dice el proveedor, y cada pago regresa por donde entró y por
 * lo que entró: ni más, ni por otro lado.
 */

export interface PagoAnotado extends PagoDeReserva {
  readonly id: string;
  readonly tipo: 'anticipo' | 'garantia';
  /** Lo que se le pidió. `centavos` es lo que entró, si fue otra cosa. */
  readonly pedido: number;
}

/** Lo que llegó por otro monto. Si sólo se guardó una tarjeta no entró nada, y no hay qué regresar. */
const regresaLoRaro = ({ centavos }: PagoAnotado): EstadoDePago => (centavos > 0 ? 'por-devolver' : 'suelta');

/** Lo que dijo el proveedor de un pago. */
export interface DiceElProveedor {
  readonly que: 'pagado' | 'guardada' | 'no-paso';
  readonly centavos: number;
}

/** Cómo queda con ese aviso. Nulo: ya se sabía, no le cambia nada. */
export function trasElAviso({ estado, tipo, pedido }: PagoAnotado, { que, centavos }: DiceElProveedor): EstadoDePago | null {
  if (que === 'no-paso') return estado === 'abierto' ? 'no-paso' : null;
  // Uno que ya se había cerrado, y aun así lo pagaron, es dinero que entró: cuenta.
  if (!['abierto', 'cerrado', 'no-paso'].includes(estado)) return null;
  const esperado = tipo === 'garantia' ? 'guardada' : 'pagado';
  // Otro monto u otra cosa no confirma: lo ve una persona.
  return que === esperado && centavos === pedido ? esperado : 'raro';
}

export interface Queda {
  readonly id: string;
  readonly estado: EstadoDePago;
}

/** Al soltar una reserva se regresa todo lo que sigue aquí. `leCuesta`: canceló tarde, y se le había dicho cuánto. */
export function alSoltarla(pagos: readonly PagoAnotado[], leCuesta: boolean): readonly Queda[] {
  const queda = (pago: PagoAnotado): EstadoDePago => {
    const { estado } = pago;
    if (estado === 'abierto') return 'cerrado';
    if (estado === 'raro') return regresaLoRaro(pago);
    if (estado === 'pagado') return leCuesta ? estado : 'por-devolver';
    if (estado === 'guardada') return leCuesta ? 'por-cobrar' : 'suelta';
    return estado;
  };
  return pagos.flatMap((pago) => (queda(pago) === pago.estado ? [] : [{ id: pago.id, estado: queda(pago) }]));
}

/** La garantía de quien no llegó. */
export const alCobrarla = (pagos: readonly PagoAnotado[]): readonly Queda[] =>
  pagos.filter(({ estado }) => estado === 'guardada').map(({ id }) => ({ id, estado: 'por-cobrar' }));

/** Lo que se atoró se vuelve a pedir; lo que llegó por otro monto, y lo que se quedó en una que se venció, se regresa. */
export const alReintentar = (pagos: readonly PagoAnotado[], vencida: boolean): readonly Queda[] =>
  pagos.flatMap((pago): readonly Queda[] => {
    const { id, estado, falta } = pago;
    if (estado === 'raro') return [{ id, estado: regresaLoRaro(pago) }];
    if (vencida && estado === 'pagado') return [{ id, estado: 'por-devolver' }];
    if (vencida && estado === 'guardada') return [{ id, estado: 'suelta' }];
    return estado === 'atorado' ? [{ id, estado: falta === 'cobrar' ? 'por-cobrar' : 'por-devolver' }] : [];
  });

/** Cómo queda después de pedirle al proveedor que lo moviera. */
export function trasMoverlo(estado: 'por-devolver' | 'por-cobrar', salio: boolean): Pick<PagoDeReserva, 'estado' | 'falta'> {
  const devolvia = estado === 'por-devolver';
  if (salio) return { estado: devolvia ? 'devuelto' : 'cobrado', falta: null };
  return { estado: 'atorado', falta: devolvia ? 'devolver' : 'cobrar' };
}
