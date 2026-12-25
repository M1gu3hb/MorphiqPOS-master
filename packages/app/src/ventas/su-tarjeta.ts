import { repoFidelidad } from '@morphiqpos/data';
import { alDevolver, type Movimiento } from '@morphiqpos/domain/fidelidad';

import { aNumero } from '../entradas.ts';
import { escribir, movimientosDe, revertir, subir, type Donde } from '../fidelidad/en-la-mano.ts';
import { leerPrograma } from '../fidelidad/programa.ts';
import type { Contexto } from '../mesas/apartar.ts';

/**
 * Cambió lo que `queda` cobrado de una venta, sin la propina: se devolvió algo, o se deshizo una devolución (`deshace`,
 * cuándo se había hecho). La tarjeta de cliente frecuente que la sumó se pone al día en la misma transacción, con la
 * cuenta ya apartada, y nunca la detiene: tampoco apagada o borrada.
 */
export async function alDiaConSuTarjeta(
  ctx: Contexto,
  cuentaId: string,
  { queda, deshace }: { readonly queda: bigint; readonly deshace: Date | null },
  hoy: string,
): Promise<void> {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  const suya = await repoFidelidad.dondeSumo(tx, organizacionId, cuentaId);
  if (suya === null) return;
  await repoFidelidad.apartarAunqueNoEste(tx, organizacionId, suya.tarjetaId);
  const movimientos = await movimientosDe(tx, organizacionId, suya.tarjetaId);
  const cambia = alDevolver(movimientos, cuentaId, { queda: aNumero(queda), deshace: deshace?.getTime() ?? null });
  if (cambia === null) return;
  const { que, sobre, cuanto } = cambia;
  const donde = { ...suya, hoy };
  if (que === 'regresa') {
    await revertir(ctx, donde, movimientos, sobre.grupo, 'regresa');
    return;
  }
  const corrige = que === 'vuelve' ? await sumarDeNuevo(ctx, donde, movimientos, sobre) : sobre.id;
  if (cuanto !== 0) await escribir(ctx, donde, [{ que: 'parte', de: sobre.de, cuanto, sobre: corrige, cuentaId }]);
}

/** Lo mismo que había sumado, con la regla y el día de entonces: no gasta lo que se puede sumar hoy. */
async function sumarDeNuevo(
  ctx: Contexto,
  donde: Donde,
  movimientos: readonly Movimiento[],
  { que, de, cuanto, cuentaId, consumo, cobrado, regla, dia }: Movimiento,
): Promise<string> {
  const { organizacionId } = ctx.ambito;
  const { programa } = await leerPrograma(ctx.tx, organizacionId);
  const base = { que, de, cuanto, cuentaId, consumo, cobrado, regla };
  const eseDia = { ...donde, hoy: dia };
  // Si el negocio ya junta otra cosa, eso no da premios.
  const [movimiento = ''] =
    programa.como === de
      ? [(await subir(ctx, { programa, movimientos, donde: eseDia }, base, {})).movimiento]
      : await escribir(ctx, eseDia, [base]);
  if (cuentaId !== null) await repoFidelidad.usar(ctx.tx, organizacionId, cuentaId, movimiento);
  return movimiento;
}
