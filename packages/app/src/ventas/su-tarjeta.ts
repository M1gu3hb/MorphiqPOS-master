import { regresarLoDeLaCuenta } from '../fidelidad/deshacer.ts';
import type { Contexto } from '../mesas/apartar.ts';

/**
 * Cambió lo que queda cobrado de una venta: se devolvió algo, o se deshizo una devolución. La tarjeta de cliente
 * frecuente que la sumó se pone al día en la misma transacción, y nunca la detiene.
 *
 * Sin nada cobrado regresa todo lo que sumó, igual que al cancelar el cobro. Lo de una devolución en parte, y lo que
 * vuelve al deshacerla, lo decide `fidelidad`: se contesta aquí mismo, con `quedaCentavos`, sin la propina.
 */
export async function alDiaConSuTarjeta(
  ctx: Contexto,
  cuentaId: string,
  quedaCentavos: bigint,
  hoy: string,
): Promise<void> {
  if (quedaCentavos === 0n) await regresarLoDeLaCuenta(ctx, cuentaId, hoy);
}
