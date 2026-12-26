import type { SeccionDeCarta, SeccionDeVuelta, SeccionQuitada } from '@morphiqpos/contracts';
import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoPlatillos, repoSeccionesDeCarta } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { cartaInvalida } from './entradas.ts';
import { apartarSecciones, exigirOtroNombre, suSeccion } from './secciones.ts';

/** Quitar una sección de la carta y regresarla. Sus platillos pasan a otra; lo vendido y las comandas no cambian. */

const idsDe = (platillos: readonly { readonly id: string }[]) => platillos.map((uno) => uno.id);

/** Los pasa de una a la otra, al final y en el orden que tenían. */
async function pasar(
  { tx, ambito }: Contexto,
  platillos: readonly { readonly id: string }[],
  que: { readonly de: SeccionDeCarta; readonly a: SeccionDeCarta },
): Promise<void> {
  const { organizacionId } = ambito;
  const orden = idsDe([...(await repoSeccionesDeCarta.susPlatillos(tx, organizacionId, que.a.id)), ...platillos]);
  await repoPlatillos.apartarPlatillos(tx, organizacionId, orden);
  await repoSeccionesDeCarta.pasar(tx, organizacionId, idsDe(platillos), que);
  await repoPlatillos.ordenarPlatillos(tx, organizacionId, orden);
}

/**
 * Quita una sección. Si tiene platillos, hay que decir a cuál pasan; cuentan también los que ya no están en la carta,
 * que de ahí regresan.
 */
export const quitarSeccion = definirComando({
  nombre: 'carta.quitar_seccion',
  entidad: 'categoria',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({ id, pasarA: id.nullable().default(null) }),
  ejecutar: async (ctx: Contexto, { id: seccionId, pasarA }): Promise<SeccionQuitada> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const secciones = await apartarSecciones(ctx);
    const de = suSeccion(secciones, seccionId);
    const platillos = await repoSeccionesDeCarta.susPlatillos(tx, organizacionId, seccionId);
    const a = platillos.length === 0 ? null : aCual(secciones, de, pasarA, platillos);
    if (a !== null) {
      const repetido = await repoSeccionesDeCarta.elRepetido(tx, organizacionId, de.id, a.id);
      if (repetido !== null) {
        throw cartaInvalida(`En ${a.nombre} ya hay otro ${repetido}. Cámbiale el nombre a uno de los dos y vuelve a intentarlo.`);
      }
      await pasar(ctx, platillos, { de, a });
    }
    const { nombre } = de;
    const pasaronA = a?.id ?? null;
    await repoSeccionesDeCarta.quitar(tx, organizacionId, { id: seccionId, nombre, pasaronA, platillos: idsDe(platillos) }, ahora);
    ctx.auditar({ entidadId: seccionId, payload: { nombre, pasaronA: a?.nombre ?? null, platillos: idsDe(platillos) } });
    return { id: seccionId, pasaronA, platillos: platillos.length };
  },
});

function aCual(
  secciones: readonly SeccionDeCarta[],
  de: SeccionDeCarta,
  pasarA: string | null,
  platillos: readonly repoSeccionesDeCarta.SuPlatillo[],
): SeccionDeCarta {
  if (pasarA !== null && pasarA !== de.id) return suSeccion(secciones, pasarA);
  const son = platillos.length;
  const enLaCarta = platillos.filter((uno) => uno.activo).length;
  const cuantos = son === 1 ? '1 platillo' : `${String(son)} platillos`;
  const deEsos = enLaCarta === 0 ? '' : `${String(son - enLaCarta)} `;
  const fuera = enLaCarta === son ? '' : `, ${deEsos}ya fuera de la carta`;
  throw new ErrorDominio(
    CODIGOS_ERROR.CATALOGO_INVALIDO,
    `${de.nombre} tiene ${cuantos}${fuera}. Di a qué otra sección pasan.`,
    { platillos: son, enLaCarta },
  );
}

/** Regresa una que se quitó, a su lugar y con los suyos. El que alguien puso después en otra parte ahí se queda. */
export const volverSeccion = definirComando({
  nombre: 'carta.volver_seccion',
  entidad: 'categoria',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: seccionId }): Promise<SeccionDeVuelta> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    const secciones = await apartarSecciones(ctx);
    const era = (await repoSeccionesDeCarta.leerQuitadas(tx, organizacionId)).find((una) => una.id === seccionId);
    if (era === undefined) throw cartaInvalida('Esa sección no se ha quitado de la carta.');
    exigirOtroNombre(secciones, era.nombre, seccionId);
    await repoSeccionesDeCarta.regresar(tx, organizacionId, seccionId);
    const a = suSeccion(await repoPlatillos.leerSecciones(tx, organizacionId), seccionId);

    const de = secciones.find((una) => una.id === era.pasaronA);
    const ahi = new Set(de && idsDe(await repoSeccionesDeCarta.susPlatillos(tx, organizacionId, de.id)));
    const vuelven = era.platillos.filter((uno) => ahi.has(uno)).map((uno) => ({ id: uno }));
    if (de !== undefined) await pasar(ctx, vuelven, { de, a });
    const seQuedaron = await repoSeccionesDeCarta.susNombres(tx, organizacionId, era.platillos.filter((uno) => !ahi.has(uno)));
    ctx.auditar({ entidadId: seccionId, payload: { nombre: era.nombre, platillos: idsDe(vuelven), seQuedaron } });
    return { ...a, platillos: vuelven.length, seQuedaron };
  },
});
