import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoClientes, repoFidelidad, repoPublico } from '@morphiqpos/data';

import { borrarLoSuyo, sinQuedarseLoDeOtro } from '../fidelidad/de-quien-es.ts';
import { nombreEnLaTarjeta, telefonoDeSuFicha } from '../fidelidad/de-su-ficha.ts';
import { juntarTarjetas, loJuntado, type LoQuePaso } from '../fidelidad/juntar.ts';
import type { Contexto } from '../mesas/apartar.ts';

/**
 * La ficha y la tarjeta de cliente frecuente son la misma persona: lo que se le haga a una se le hace a la otra. Las une el
 * teléfono, así que si dos fichas lo comparten, comparten la tarjeta; se va hasta que se va la última.
 *
 * Se llama ya con las fichas cambiadas. Sin tarjeta no hace nada, y con el programa apagado hace lo mismo. Si lo juntado cambió
 * de número o de tarjeta, contesta cuánto era, para el rastro.
 */

interface Ficha {
  readonly id: string;
  readonly nombre: string;
  readonly telefono: string | null;
}

/** La tarjeta de ese teléfono, y quién más lo tiene entre los que siguen en la lista. */
async function laDe({ tx, ambito }: Contexto, telefono: string | null, menos: string) {
  if (telefono === null) return null;
  const { organizacionId } = ambito;
  const suya = await repoFidelidad.leerDelTelefono(tx, organizacionId, telefono);
  if (suya === null) return null;
  return { id: suya.id, telefono, deOtro: await repoClientes.quienMasLoTiene(tx, organizacionId, telefono, menos) };
}

const llamarla = ({ tx, ambito }: Contexto, tarjeta: string, nombre: string) =>
  repoFidelidad.ponerDatosDeTarjeta(tx, ambito.organizacionId, tarjeta, { nombre: nombreEnLaTarjeta(nombre) || 'Cliente' });

/** Pasa a ser de `ficha`, con el teléfono que tenga ahora: cambia de número o, si ahí ya había una, se juntan. */
async function pasarla(
  ctx: Contexto,
  tarjeta: { readonly id: string; readonly telefono: string },
  ficha: Ficha,
  telefono: string,
): Promise<LoQuePaso | null> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const alla = await laDe(ctx, telefono, ficha.id);
  const datos = { nombre: nombreEnLaTarjeta(alla?.deOtro?.nombre ?? ficha.nombre) || 'Cliente', telefono };
  if (alla !== null) return juntarTarjetas(ctx, { queda: alla.id, seVa: tarjeta.id, datos });
  const paso = await loJuntado(ctx, tarjeta.id);
  await sinQuedarseLoDeOtro(ctx, paso === null ? [] : [tarjeta.id], async () => {
    await repoFidelidad.ponerDatosDeTarjeta(tx, organizacionId, tarjeta.id, datos);
    return tarjeta.id;
  });
  await repoPublico.olvidarTelefono(tx, organizacionId, tarjeta.telefono, ahora);
  return paso;
}

/** Se unieron dos fichas: lo que llevaba la tarjeta de `seVa` se suma en la de `queda`. */
export async function alUnirFichas(ctx: Contexto, queda: Ficha, seVa: Ficha): Promise<LoQuePaso | null> {
  const era = telefonoDeSuFicha(seVa.telefono);
  // Si a la que queda le faltaba, ya heredó el de la otra.
  const telefono = telefonoDeSuFicha(queda.telefono) ?? era;
  const suya = await laDe(ctx, era, seVa.id);
  if (suya === null || telefono === null) return null;
  if (telefono !== era && suya.deOtro === null) return pasarla(ctx, suya, queda, telefono);
  await llamarla(ctx, suya.id, telefono === era ? queda.nombre : (suya.deOtro?.nombre ?? queda.nombre));
  return null;
}

/** Se borró la ficha: de su tarjeta se van el nombre y el teléfono, y su código y su enlace dejan de servir. */
export async function alBorrarFicha(ctx: Contexto, ficha: Ficha): Promise<void> {
  const suya = await laDe(ctx, telefonoDeSuFicha(ficha.telefono), ficha.id);
  if (suya === null) return;
  if (suya.deOtro !== null) return llamarla(ctx, suya.id, suya.deOtro.nombre);
  await borrarLoSuyo(ctx.tx, ctx.ambito.organizacionId, suya.id, ctx.ahora);
}

/** Le cambiaron el nombre o el teléfono. */
export async function alCorregirFicha(ctx: Contexto, antes: Ficha, ahora: Ficha): Promise<LoQuePaso | null> {
  const [era, es] = [antes, ahora].map(({ telefono }) => telefonoDeSuFicha(telefono));
  if (era === es && antes.nombre === ahora.nombre) return null;
  const suya = await laDe(ctx, era ?? null, ahora.id);
  if (era !== es && suya !== null && suya.deOtro === null) {
    if (es != null) return pasarla(ctx, suya, ahora, es);
    if ((await loJuntado(ctx, suya.id)) !== null) {
      throw new ErrorDominio(
        CODIGOS_ERROR.TRANSICION_INVALIDA,
        'Su tarjeta va con ese teléfono y tiene algo juntado. Cámbialo por otro, o borra antes su tarjeta.',
      );
    }
    await borrarLoSuyo(ctx.tx, ctx.ambito.organizacionId, suya.id, ctx.ahora);
    return null;
  }
  // La del número de antes se queda con quien también lo tiene; la del que tiene ahora, si es sólo suyo, dice su nombre.
  if (era !== es && suya?.deOtro != null) await llamarla(ctx, suya.id, suya.deOtro.nombre);
  const la = era === es ? suya : await laDe(ctx, es ?? null, ahora.id);
  if (la?.deOtro === null) await llamarla(ctx, la.id, ahora.nombre);
  return null;
}
