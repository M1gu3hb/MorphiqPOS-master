import { ROLES, type Agotado } from '@morphiqpos/contracts';
import { repoPlatillos } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { cartaInvalida } from './entradas.ts';

/**
 * Se acabó, o volvió a haber. Lo marca cualquiera del servicio y dura hasta que termina el día de trabajo. Contesta
 * cómo quedó de verdad: un platillo sigue agotado si a un grupo obligatorio suyo no le queda nada que elegir.
 */
export const agotar = definirComando({
  nombre: 'carta.agotar',
  entidad: 'producto',
  escribe: true,
  roles: ROLES.filter((rol) => rol !== 'almacen'),
  entrada: z.object({ tipo: z.enum(['platillo', 'opcion']), id, agotado: z.boolean() }),
  ejecutar: async ({ tx, ambito, ahora, auditar }: Contexto, { agotado, ...cual }): Promise<Agotado> => {
    const { organizacionId } = ambito;
    const losAgotados = async () =>
      (await repoPlatillos.leerPlatillos(tx, organizacionId, ahora)).filter((uno) => uno.activo && uno.agotado);
    const antes = new Set((await losAgotados()).map((uno) => uno.id));
    const hasta = agotado ? await repoPlatillos.finDelDia(tx, await leerAjustes(tx, organizacionId, ahora)) : null;
    if (!(await repoPlatillos.agotar(tx, organizacionId, cual, hasta))) {
      throw cartaInvalida('Eso ya no está en la carta.');
    }
    const ahoraSi = await losAgotados();
    const tambien = ahoraSi
      .filter((uno) => uno.id !== cual.id && !antes.has(uno.id))
      .map(({ id: suyo, nombre }) => ({ id: suyo, nombre }));
    auditar({ entidadId: cual.id, payload: { tipo: cual.tipo, agotado, tambien: tambien.map((uno) => uno.id) } });
    return { id: cual.id, agotado: agotado || ahoraSi.some((uno) => uno.id === cual.id), tambien };
  },
});
