import type { SeccionDeCarta } from '@morphiqpos/contracts';
import { repoPlatillos, repoSeccionesDeCarta } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { idONulo } from '../inventario/entradas.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { cambioMientras, cartaInvalida, conNombre, idsEntrada, llano, losMismos } from './entradas.ts';

/** Las secciones de la carta: crearlas, cambiarles el nombre y ordenarlas. Quitarlas va en `quitar-seccion.ts`. */

const SECCIONES = 200;

/** Todas las de la carta, apartadas y en su orden. */
export async function apartarSecciones({ tx, ambito }: Contexto): Promise<readonly SeccionDeCarta[]> {
  await repoSeccionesDeCarta.apartarTodas(tx, ambito.organizacionId);
  return repoPlatillos.leerSecciones(tx, ambito.organizacionId);
}

export function suSeccion(secciones: readonly SeccionDeCarta[], cual: string): SeccionDeCarta {
  const suya = secciones.find((una) => una.id === cual);
  if (suya === undefined) throw cartaInvalida('Esa sección ya no está en la carta.');
  return suya;
}

export function exigirOtroNombre(secciones: readonly SeccionDeCarta[], nombre: string, menos: string | null): void {
  if (!secciones.some((una) => una.id !== menos && llano(una.nombre) === llano(nombre))) return;
  throw cartaInvalida(`Ya hay otra sección que se llama ${nombre}.`);
}

/** Una nueva, al final de la carta y con la estación general; o el nombre de una que ya está. */
export const guardarSeccion = definirComando({
  nombre: 'carta.guardar_seccion',
  entidad: 'categoria',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({
    /** Nulo: es nueva. */
    id: idONulo,
    nombre: conNombre.nombre,
    /** Como se llamaba para quien la cambió. */
    antes: z.string().optional(),
  }),
  ejecutar: async (ctx: Contexto, { id: cual, nombre, antes }): Promise<SeccionDeCarta> => {
    const { organizacionId } = ctx.ambito;
    const secciones = await apartarSecciones(ctx);
    const era = cual === null ? null : suSeccion(secciones, cual);
    if (era !== null && antes !== undefined && antes !== era.nombre) {
      throw cambioMientras(`Alguien más le cambió el nombre: ahora se llama ${era.nombre}.`);
    }
    exigirOtroNombre(secciones, nombre, cual);
    if (era === null && secciones.length >= SECCIONES) throw cartaInvalida('La carta ya no acepta más secciones.');
    if (era !== null) await repoSeccionesDeCarta.renombrar(ctx.tx, organizacionId, era.id, nombre);
    const seccionId = era?.id ?? (await repoSeccionesDeCarta.crear(ctx.tx, organizacionId, nombre));
    ctx.auditar({ entidadId: seccionId, payload: { antes: era?.nombre ?? null, despues: nombre } });
    return suSeccion(await repoPlatillos.leerSecciones(ctx.tx, organizacionId), seccionId);
  },
});

/** El orden de las secciones, completo. Si mientras tanto entró o salió una, o alguien más las acomodó, se vuelve a pedir. */
export const ordenarSecciones = definirComando({
  nombre: 'carta.ordenar_secciones',
  entidad: 'categoria',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({
    seccionIds: z.array(id).min(1).pipe(idsEntrada(SECCIONES)),
    /** Como las veía quien las acomodó. */
    antes: idsEntrada(SECCIONES).optional(),
  }),
  ejecutar: async (ctx: Contexto, { seccionIds, antes }) => {
    const { organizacionId } = ctx.ambito;
    const son = (await apartarSecciones(ctx)).map((una) => una.id);
    const sigueIgual = antes === undefined || antes.join() === son.join();
    if (!losMismos(son, seccionIds) || !sigueIgual) {
      throw cambioMientras('Las secciones de la carta cambiaron mientras las acomodabas.');
    }
    await repoSeccionesDeCarta.ordenar(ctx.tx, organizacionId, seccionIds);
    ctx.auditar({ entidadId: organizacionId, payload: { antes: son, despues: seccionIds } });
    return { seccionIds };
  },
});
