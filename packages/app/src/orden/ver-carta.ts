import { repoCarta } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';

/** La carta con sus opciones y lo que se agotó hoy. Sólo lee. */
export const verCarta = definirComando({
  nombre: 'carta.ver',
  entidad: 'producto',
  escribe: false,
  roles: DEL_PISO,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto) =>
    repoCarta.leerCarta(tx, ambito.organizacionId, ahora),
});
