import { randomUUID } from 'node:crypto';

import { repoFidelidad, repoPublico } from '@morphiqpos/data';
import { alUnir, foto, suma, type Foto, type Movimiento, type Programa } from '@morphiqpos/domain/fidelidad';

import { leerAjustes } from '../ajustes.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { borrarLoSuyo, sinQuedarseLoDeOtro } from './de-quien-es.ts';
import { escribir, movimientosDe } from './en-la-mano.ts';
import { leerPrograma } from './programa.ts';

interface Una {
  readonly id: string;
  readonly movimientos: readonly Movimiento[];
  readonly va: Foto;
  /** Algo que todavía le vale, aunque el negocio ya no junte así. */
  readonly tieneAlgo: boolean;
  readonly vencio: boolean;
}

/** Lo que llevaba la tarjeta que cambió de manos, para el rastro. Nunca de quién era. */
export interface LoQuePaso {
  readonly saldo: number;
  readonly premios: number;
}

async function tomar({ tx, ambito, ahora }: Contexto, programa: Programa, id: string): Promise<Una> {
  const movimientos = await movimientosDe(tx, ambito.organizacionId, id);
  const va = foto(programa, movimientos, ahora.getTime());
  const vencio = va.vence !== null && ahora.getTime() >= va.vence;
  const juntado = (['visitas', 'puntos'] as const).some((de) => suma(movimientos, de) !== 0);
  return { id, movimientos, va, vencio, tieneAlgo: !vencio && (juntado || va.ganados.length > 0) };
}

const loQueLleva = ({ tieneAlgo, va }: Una): LoQuePaso | null =>
  tieneAlgo ? { saldo: va.saldo, premios: va.ganados.length } : null;

/** Lo que tiene juntado y los premios sin usar, con ella ya apartada. Nulo: nada. */
export async function loJuntado(ctx: Contexto, tarjetaId: string): Promise<LoQuePaso | null> {
  const { programa } = await leerPrograma(ctx.tx, ctx.ambito.organizacionId);
  await repoFidelidad.apartarAunqueNoEste(ctx.tx, ctx.ambito.organizacionId, tarjetaId);
  return loQueLleva(await tomar(ctx, programa, tarjetaId));
}

/**
 * Dos tarjetas son de la misma persona: lo de una pasa a la otra, y la que se queda dice `datos`. Funciona igual con el
 * programa apagado. De la que ya venció no pasa nada; si la que se iba a quedar no tiene nada, se queda la otra. Contesta lo
 * que llevaba la de `seVa`.
 *
 * Lo que pasó no se copia: es lo mismo, con otra dueña. Así una cuenta o un premio siguen contando una sola vez, y el
 * que se usó en una cuenta que sigue abierta tiene a dónde volver.
 */
export async function juntarTarjetas(
  ctx: Contexto,
  { queda, seVa, datos }: {
    readonly queda: string;
    readonly seVa: string;
    readonly datos: { readonly nombre: string; readonly telefono: string };
  },
): Promise<LoQuePaso | null> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const { programa } = await leerPrograma(tx, organizacionId);
  // Siempre en el mismo orden: dos que las tomen a la vez no se esperan entre sí.
  const telefonos: string[] = [];
  for (const id of [queda, seVa].sort()) {
    const una = await repoFidelidad.apartarTarjeta(tx, organizacionId, id);
    if (una !== null) telefonos.push(una.telefono);
  }
  const [pedida, otra] = [await tomar(ctx, programa, queda), await tomar(ctx, programa, seVa)];
  const [sigue, deja] = !pedida.tieneAlgo && otra.tieneAlgo ? [otra, pedida] : [pedida, otra];

  const llevan = [sigue, deja].filter((una) => una.tieneAlgo).map(({ id }) => id);
  await sinQuedarseLoDeOtro(ctx, llevan, async () => {
    await repoFidelidad.heredarDelEquipo(tx, organizacionId, { de: deja.id, a: sigue.id });
    if (!deja.vencio && deja.movimientos.length > 0) await pasarLoJuntado(ctx, programa, sigue, deja);
    await borrarLoSuyo(tx, organizacionId, deja.id, ahora);
    await repoFidelidad.ponerDatosDeTarjeta(tx, organizacionId, sigue.id, datos);
    return sigue.id;
  });
  // Quien comprobó el número que ya no es suyo tampoco la abre con él.
  for (const telefono of telefonos.filter((uno) => uno !== datos.telefono)) {
    await repoPublico.olvidarTelefono(tx, organizacionId, telefono, ahora);
  }
  return loQueLleva(otra);
}

async function pasarLoJuntado(ctx: Contexto, programa: Programa, sigue: Una, deja: Una): Promise<void> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  await repoFidelidad.pasarMovimientos(tx, organizacionId, { de: deja.id, a: sigue.id });
  const juntos = foto(programa, await movimientosDe(tx, organizacionId, sigue.id), ahora.getTime());
  // Lo que en una ya era de antes de vencer, en la otra todavía valía.
  const perdidos = [...sigue.va.ganados, ...deja.va.ganados].filter(({ id }) => !juntos.ganados.some((uno) => uno.id === id));
  const { gana, llena } = alUnir(programa, sigue.va, deja.va);
  const de = programa.como;
  const ganados = [...perdidos.map(({ premio }) => premio), ...gana].map((premio) => ({
    id: randomUUID(), que: 'gana' as const, de, cuanto: 0, premio,
  }));
  if (ganados.length === 0) return;
  const lleno = llena === null ? [] : [{ que: 'llena' as const, de, cuanto: -llena, sobre: ganados.at(-1)?.id ?? null }];
  const ultimo = deja.movimientos.at(-1)?.id ?? '';
  const sucursalId = ambito.sucursalId ?? (await repoFidelidad.dondeEsta(tx, organizacionId, ultimo))?.sucursalId;
  if (sucursalId === undefined) return;
  const { hoy } = await leerAjustes(tx, organizacionId, ahora);
  await escribir(ctx, { tarjetaId: sigue.id, sucursalId, hoy }, [...ganados, ...lleno]);
}
