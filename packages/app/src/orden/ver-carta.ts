import { repoCarta } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_COCINA, DEL_PISO } from '../mesas/roles.ts';

/** La carta con sus opciones y lo que se agotó hoy. Sólo lee. */
export const verCarta = definirComando({
  nombre: 'carta.ver',
  entidad: 'producto',
  escribe: false,
  roles: [...new Set([...DEL_PISO, ...DE_LA_COCINA])],
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto) =>
    repoCarta.leerCarta(tx, ambito.organizacionId, ahora),
});
