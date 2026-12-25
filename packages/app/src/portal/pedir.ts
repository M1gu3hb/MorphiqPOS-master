import { repoPortal } from '@morphiqpos/data';
import { confirmaElMesero } from '@morphiqpos/domain/portal';

import type { CuentaConSusMesas } from '../mesas/apartar.ts';
import { mandarLoNuevo } from '../orden/enviar.ts';
import { comoQuedo } from '../venta/recalcular.ts';
import { esperaAparte } from './aparte.ts';
import { NoSePudo } from './correr.ts';
import { ponerEnLaCuenta, type PorEntrar } from './en-la-cuenta.ts';
import type { EnLaMesa } from './gestos.ts';
import { comoOpciones, cotizar, leerDelMenu } from './precio.ts';

/**
 * Sale lo de toda la mesa, al precio de este momento. Lo que se acabó no detiene lo demás: se queda a la vista. Si algo subió
 * desde lo que tenían a la vista, no sale nada: primero ven el precio nuevo. El segundo que toca «Pedir» ya no encuentra nada
 * junto, así que dos toques nunca hacen dos pedidos.
 *
 * En una mesa sin abrir se queda esperando: entra a la comanda cuando la abran (`seguir.ts`). Con la cuenta ya pedida también
 * espera, hasta que el mesero lo acepte (`aparte.ts`).
 */
export async function pedir(
  mesa: EnLaMesa,
  visto: Readonly<Record<string, number>>,
): Promise<Readonly<Record<string, unknown>>> {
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
  const subio = salen.some(
    ({ renglon, precioCentavos }) => precioCentavos > BigInt(visto[renglon.id] ?? renglon.precioCentavos),
  );
  if (subio) throw new NoSePudo('subio');

  const aparte = cuenta !== null && (await esperaAparte(ctx, cuenta.cuenta));
  const ronda = { visitaId: visita.id, lugarId: yo.id, enCuenta: cuenta !== null && !aparte };
  const rondaId = await repoPortal.abrirRonda(tx, organizacionId, ronda, ahora);
  for (const { renglon, elegidas, precioCentavos } of salen) {
    await repoPortal.escribirRenglonDelPortal(tx, renglon.id, {
      ronda_id: rondaId,
      precio_centavos: precioCentavos,
      opciones: JSON.stringify(elegidas),
    });
  }
  await repoPortal.decirle(tx, visita.id, null, ahora);

  // Alguien pidió por todos: los demás también están ahí, esperando a que les abran.
  for (const lugarId of new Set(salen.map(({ renglon }) => renglon.lugarId))) {
    await repoPortal.escribirLugar(tx, lugarId, { toco_en: ahora });
  }

  const rastro = { rondaId, renglones: salen.length, seQuedan: juntando.length - salen.length };
  if (cuenta === null) return rastro;
  if (aparte) return { ...rastro, aparte };
  const confirma = (await loConfirmaElMesero(mesa, cuenta, salen)) ? 'mesero' : 'mesa';
  const quedo = await ponerEnLaCuenta(ctx, cuenta.cuenta, ajustes, lugares, salen);
  if (confirma === 'mesa') await mandarEsta(mesa, cuenta, salen);
  return { ...rastro, confirma, ...comoQuedo(quedo) };
}

async function loConfirmaElMesero(
  { ctx, ajustes, yo }: EnLaMesa,
  { cuenta }: CuentaConSusMesas,
  salen: readonly PorEntrar[],
): Promise<boolean> {
  const telefonos = [...new Set([yo.id, ...salen.map(({ renglon }) => renglon.lugarId)])];
  const confirmados = await repoPortal.yaConfirmados(ctx.tx, telefonos);
  // Partirlo en varios envíos no lo hace menos.
  const antes = await repoPortal.desdeElMesero(ctx.tx, cuenta.id);
  return confirmaElMesero({
    confirma: ajustes.portal.confirma,
    estrena: telefonos.some((lugarId) => !confirmados.has(lugarId)),
    conDescuento: cuenta.descuento !== null,
    piezas: salen.reduce((suma, { renglon }) => suma + renglon.cantidad, antes.piezas),
    centavos: salen.reduce(
      (suma, { renglon, precioCentavos }) => suma + precioCentavos * BigInt(renglon.cantidad),
      antes.centavos,
    ),
  });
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
