import { repoCuentas, repoPortal } from '@morphiqpos/data';

import { ponerAlDia } from '../cocina/al-dia.ts';
import type { CuentaConSusMesas } from '../mesas/apartar.ts';
import { mandarLoNuevo } from '../orden/enviar.ts';
import { comoQuedo } from '../venta/recalcular.ts';
import { NoSePudo } from './correr.ts';
import { ponerEnLaCuenta, type PorEntrar } from './en-la-cuenta.ts';
import type { EnLaMesa } from './gestos.ts';
import { comoOpciones, cotizar, leerDelMenu } from './precio.ts';

/**
 * Sale lo de toda la mesa, al precio de este momento. Lo que se acabó no detiene lo demás: se queda a la vista. El segundo
 * que toca «Pedir» ya no encuentra nada junto, así que dos toques nunca hacen dos pedidos.
 *
 * En una mesa sin abrir se queda esperando: entra a la comanda cuando la abran (`seguir.ts`).
 */
export async function pedir(mesa: EnLaMesa): Promise<Readonly<Record<string, unknown>>> {
  const { ctx, visita, yo, lugares, cuenta, ajustes } = mesa;
  const { tx, ahora, ambito } = ctx;
  const { organizacionId } = ambito;
  const todos = await repoPortal.leerRenglonesDelPortal(tx, visita.id);
  const juntando = todos.filter(({ rondaId }) => rondaId === null);
  if (juntando.length === 0) throw new NoSePudo('vacio');

  const menu = await leerDelMenu(
    ctx,
    ajustes,
    juntando.map(({ productoId }) => productoId),
  );
  const salen = juntando.flatMap((renglon): PorEntrar[] => {
    const platillo = menu.get(renglon.productoId);
    const hoy = cotizar(platillo, comoOpciones(renglon.opciones));
    return platillo === undefined || hoy === null ? [] : [{ renglon, platillo, ...hoy }];
  });
  if (salen.length === 0) throw new NoSePudo('agotado');

  const ronda = { visitaId: visita.id, lugarId: yo.id, enCuenta: cuenta !== null };
  const rondaId = await repoPortal.abrirRonda(tx, organizacionId, ronda, ahora);
  for (const { renglon, elegidas, precioCentavos } of salen) {
    await repoPortal.escribirRenglonDelPortal(tx, renglon.id, {
      ronda_id: rondaId,
      precio_centavos: precioCentavos,
      opciones: JSON.stringify(elegidas),
    });
  }
  // Si siguen pidiendo, ya no están pagando.
  await repoPortal.escribirVisita(tx, visita.id, {
    cuenta_en: null,
    propina_modo: null,
    propina_valor: null,
  });
  await repoPortal.decirle(tx, visita.id, null, ahora);

  // Alguien pidió por todos: los demás también están ahí, esperando a que les abran.
  for (const lugarId of new Set(salen.map(({ renglon }) => renglon.lugarId))) {
    await repoPortal.escribirLugar(tx, lugarId, { toco_en: ahora });
  }

  const rastro = { rondaId, renglones: salen.length, seQuedan: juntando.length - salen.length };
  if (cuenta === null) return rastro;
  const quedo = await ponerEnLaCuenta(ctx, cuenta.cuenta, ajustes, lugares, salen);
  if (ajustes.portal.confirma === 'mesa') await mandarEsta(mesa, cuenta, salen);
  else await siguenPidiendo(mesa, cuenta);
  return { ...rastro, confirma: ajustes.portal.confirma, ...comoQuedo(quedo) };
}

/** A la cocina va sólo este pedido: lo que el mesero tenga a medias es suyo. */
async function mandarEsta(
  { ctx }: EnLaMesa,
  cuenta: CuentaConSusMesas,
  salen: readonly PorEntrar[],
): Promise<void> {
  const suyos = new Set<string | null>(salen.map(({ renglon }) => renglon.id));
  await mandarLoNuevo(ctx, cuenta, ({ portalId }) => suyos.has(portalId));
}

/** La mesa que había pedido la cuenta y volvió a pedir deja de esperarla. */
async function siguenPidiendo({ ctx }: EnLaMesa, { cuenta, mesas }: CuentaConSusMesas): Promise<void> {
  if (cuenta.estado !== 'cuenta_solicitada') return;
  const { tx, ambito, ahora } = ctx;
  await repoCuentas.escribirCuenta(tx, ambito.organizacionId, cuenta.id, { estado: 'confirmada' }, ahora);
  await ponerAlDia(ctx, cuenta.id, mesas, 'ocupada');
}
