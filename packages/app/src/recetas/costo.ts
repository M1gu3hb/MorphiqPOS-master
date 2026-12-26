import { CODIGOS_ERROR, ErrorDominio, type OperacionHecha } from '@morphiqpos/contracts';
import { repoInsumos } from '@morphiqpos/data';
import { costoPor } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { centavosEntrada, id } from '../entradas.ts';
import { cantidadEntrada } from '../inventario/entradas.ts';
import { yaEsOtro } from '../inventario/insumos.ts';
import { anotar } from '../inventario/operacion.ts';
import { DEL_ALMACEN } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';

/** «$185 el kilo», a mano, mientras no haya una compra. La siguiente compra lo vuelve a poner. Cero: es gratis. */
export const ponerCosto = definirComando({
  nombre: 'recetas.poner_costo',
  entidad: 'insumo',
  escribe: true,
  roles: DEL_ALMACEN,
  modulo: 'recetas',
  entrada: z.object({
    insumoId: id,
    centavos: centavosEntrada,
    por: cantidadEntrada,
    /** El que tenía al cambiarlo. Si ya es otro, lo puso una compra u otra persona: no se guarda encima. */
    antes: z.number().int().min(0).nullable().optional(),
  }),
  ejecutar: async (ctx: Contexto, { insumoId, centavos, por, antes }): Promise<OperacionHecha> => {
    const { tx, ambito } = ctx;
    const [insumo] = await repoInsumos.apartarInsumos(tx, ambito.organizacionId, [insumoId]);
    if (!insumo?.activo) {
      throw new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, 'Ese insumo ya no está en el inventario.');
    }
    if (antes !== undefined && antes !== insumo.costo) throw yaEsOtro(`el costo de ${insumo.nombre}`);
    const costo = costoPor(BigInt(centavos), por);
    // Un costo tan chico que se redondea a cero no es gratis.
    if (costo === 0 && centavos > 0) {
      throw new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, 'Ese costo es demasiado chico para esa cantidad.');
    }
    await repoInsumos.ponerCosto(tx, ambito.organizacionId, insumoId, costo);
    const hecha = await anotar(ctx, 'costo', {
      detalle: { costos: [{ insumoId, antes: insumo.costo, despues: costo }] },
    });
    ctx.auditar({ entidadId: insumoId, payload: { antes: insumo.costo, despues: costo } });
    return hecha;
  },
});
