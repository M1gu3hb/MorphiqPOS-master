import { repoCuentas, repoPortal } from '@morphiqpos/data';

import type { CuentaConSusMesas, EnServicio } from '../mesas/apartar.ts';
import { entrar } from './seguir.ts';

/**
 * Pedida la cuenta, o mientras la dividen o la pagan, lo que mande un teléfono espera aparte: no entra a la comanda, ni cambia
 * el total ni la división, hasta que el mesero lo acepte. Si se cobra antes, se quita.
 */

const SE_ESTA_COBRANDO = ['cuenta_solicitada', 'parcialmente_pagada'];

export async function esperaAparte(
  { tx, ambito }: EnServicio,
  { id, estado }: Pick<repoCuentas.CuentaApartada, 'id' | 'estado'>,
): Promise<boolean> {
  if (SE_ESTA_COBRANDO.includes(estado)) return true;
  return (await repoCuentas.leerPartes(tx, ambito.organizacionId, id)).length > 0;
}

/** De esos renglones, los que esperaban aparte entran a la cuenta. Lo demás de su pedido sigue esperando. */
export async function aceptarLoDeAparte(
  ctx: EnServicio,
  apartada: CuentaConSusMesas,
  aceptados: readonly string[],
): Promise<void> {
  const { tx, ambito } = ctx;
  const [visita] = await repoPortal.apartarVisitasDe(tx, ambito.organizacionId, {
    cuentas: [apartada.cuenta.id],
    mesas: [],
  });
  if (visita === undefined) return;
  const esperando = await repoPortal.rondasEsperando(tx, visita.id);
  if (esperando.length === 0) return;
  const renglones = await repoPortal.leerRenglonesDelPortal(tx, visita.id);
  for (const ronda of esperando) {
    const suyos = renglones.filter(({ rondaId }) => rondaId === ronda);
    const entran = suyos.filter(({ id }) => aceptados.includes(id));
    if (entran.length === 0) continue;
    const seQuedan = suyos.filter((renglon) => !entran.includes(renglon)).map(({ id }) => id);
    await repoPortal.partirRonda(tx, ronda, seQuedan);
    await entrar(ctx, apartada, visita.id, [ronda], entran);
  }
}
