import { repoPlatillos } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { cambioMientras, idsEntrada, losMismos } from './entradas.ts';

/**
 * El orden de una parte de la carta, completo. Si mientras tanto entró o salió un platillo, o alguien más la acomodó, se
 * vuelve a pedir.
 */
export const ordenarCarta = definirComando({
  nombre: 'carta.ordenar',
  entidad: 'categoria',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({
    seccionId: id,
    platilloIds: idsEntrada(500),
    /** Como la veía quien la acomodó. */
    antes: idsEntrada(500).optional(),
  }),
  ejecutar: async ({ tx, ambito, ahora, auditar }: Contexto, { seccionId, platilloIds, antes }) => {
    const { organizacionId } = ambito;
    const hay = await repoPlatillos.apartarSeccion(tx, organizacionId, seccionId);
    await repoPlatillos.apartarPlatillos(tx, organizacionId, platilloIds);
    const suyos = (await repoPlatillos.leerPlatillos(tx, organizacionId, ahora))
      .filter((uno) => uno.activo && uno.seccionId === seccionId)
      .map((uno) => uno.id);
    const sigueIgual = antes === undefined || antes.join() === suyos.join();
    if (!hay || !losMismos(suyos, platilloIds) || !sigueIgual) {
      throw cambioMientras('Esa parte de la carta cambió mientras la acomodabas.');
    }
    await repoPlatillos.ordenarPlatillos(tx, organizacionId, platilloIds);
    auditar({ entidadId: seccionId, payload: { antes: suyos, despues: platilloIds } });
    return { seccionId, platilloIds };
  },
});
