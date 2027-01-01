import { repoFidelidad } from '@morphiqpos/data';
import { alDevolver, type Movimiento, type Programa } from '@morphiqpos/domain/fidelidad';

import { aNumero } from '../entradas.ts';
import { apartarDonde, escribir, movimientosDe, revertir, subir, type Donde } from '../fidelidad/en-la-mano.ts';
import { leerPrograma } from '../fidelidad/programa.ts';
import type { Contexto } from '../mesas/apartar.ts';

/**
 * Cambió lo que `queda` cobrado de una venta, sin la propina: se devolvió algo, se canceló lo de una de sus cajas, o se
 * deshizo una devolución (`deshace`, cuándo se había hecho). La tarjeta de cliente frecuente que la sumó se pone al día en la misma transacción, con la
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
  const suya = await apartarDonde(ctx, () => repoFidelidad.dondeSumo(tx, organizacionId, cuentaId));
  if (suya === null) return;
  const { programa } = await leerPrograma(tx, organizacionId);
  const movimientos = await movimientosDe(tx, organizacionId, suya.tarjetaId);
  const cambia = alDevolver(programa, movimientos, cuentaId, {
    queda: aNumero(queda),
    deshace: deshace?.getTime() ?? null,
    ahora: ctx.ahora.getTime(),
  });
  if (cambia === null) return;
  const { que, sobre, cuanto } = cambia;
  const donde = { ...suya, hoy };
  if (que === 'regresa') {
    await revertir(ctx, donde, movimientos, sobre.grupo, 'regresa');
    return;
  }
  const corrige = que === 'vuelve' ? await sumarDeNuevo(ctx, { programa, donde, movimientos }, sobre) : sobre.id;
  if (cuanto !== 0) await escribir(ctx, donde, [{ que: 'parte', de: sobre.de, cuanto, sobre: corrige, cuentaId }]);
}

/**
 * Lo mismo que había sumado, con la regla, el día y la hora de entonces: no gasta lo que se puede sumar hoy, ni le dura más
 * por haberse devuelto y deshecho.
 */
async function sumarDeNuevo(
  { tx, ambito }: Contexto,
  { programa, donde, movimientos }: {
    readonly programa: Programa;
    readonly donde: Donde;
    readonly movimientos: readonly Movimiento[];
  },
  { que, de, cuanto, cuentaId, consumo, cobrado, regla, dia, cuando }: Movimiento,
): Promise<string> {
  const { organizacionId } = ambito;
  const entonces = { tx, ambito, ahora: new Date(cuando) };
  const base = { que, de, cuanto, cuentaId, consumo, cobrado, regla };
  const eseDia = { ...donde, hoy: dia };
  // Si el negocio ya junta otra cosa, eso no da premios.
  const [movimiento = ''] =
    programa.como === de
      ? [(await subir(entonces, { programa, movimientos, donde: eseDia }, base, {})).movimiento]
      : await escribir(entonces, eseDia, [base]);
  if (cuentaId !== null) await repoFidelidad.usar(tx, organizacionId, cuentaId, movimiento);
  return movimiento;
}
