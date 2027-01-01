import { repoFidelidad } from '@morphiqpos/data';

import type { Contexto } from '../mesas/apartar.ts';
import { apartarDonde, movimientosDe, revertir } from './en-la-mano.ts';

/**
 * El premio que se usó en una cuenta vuelve a su tarjeta, porque lo que se había regalado se va a cobrar o ya no se
 * vendió. Con la cuenta ya apartada; nunca la detiene: apagada, borrada o sin premio, no hace nada.
 */
async function regresar(
  ctx: Contexto,
  usados: readonly repoFidelidad.PremioEnUnaCuenta[],
  hoy: string,
  que: 'regresa' | 'deshace',
): Promise<readonly string[]> {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  const hechos: string[] = [];
  // Vienen por tarjeta: dos cuentas con las mismas tarjetas nunca se esperan entre sí.
  for (const { canjeId } of usados) {
    const donde = await apartarDonde(ctx, () => repoFidelidad.dondeEsta(tx, organizacionId, canjeId));
    if (donde === null) continue;
    const { tarjetaId, sucursalId } = donde;
    const movimientos = await movimientosDe(tx, organizacionId, tarjetaId);
    hechos.push(await revertir(ctx, { tarjetaId, sucursalId, hoy }, movimientos, canjeId, que));
  }
  return hechos;
}

/** Se le quitó la cortesía a ese renglón: se va a cobrar. Contesta el movimiento, o nulo si no era un premio. */
export async function regresarElDelRenglon(ctx: Contexto, renglonId: string, hoy: string): Promise<string | null> {
  const usados = await repoFidelidad.premiosEnCuenta(ctx.tx, ctx.ambito.organizacionId, { renglonId });
  return (await regresar(ctx, usados, hoy, 'deshace'))[0] ?? null;
}

/** Se canceló el cobro y la cuenta no se va a volver a cobrar: ninguno de sus premios se usó. */
export async function regresarLosDeLaCuenta(ctx: Contexto, cuentaId: string, hoy: string): Promise<void> {
  const usados = await repoFidelidad.premiosEnCuenta(ctx.tx, ctx.ambito.organizacionId, { cuentaId });
  await regresar(ctx, usados, hoy, 'regresa');
}
