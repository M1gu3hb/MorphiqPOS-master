import type { Salon } from '@morphiqpos/contracts';
import { repoSalon, type Transaccion } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando, type ContextoComando } from '../definicion.ts';
import { comoSalon } from '../mapa/acomodo.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';

/** Las mesas de la sucursal donde está quien pregunta. Sólo lee. */
export const verSalon = definirComando({
  nombre: 'salon.ver',
  entidad: 'mesa',
  escribe: false,
  roles: DEL_PISO,
  modulo: 'mesas',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: ContextoComando<Transaccion>): Promise<Salon> => {
    const sucursalId = sucursalDe(ambito);
    const { hoy } = await leerAjustes(tx, ambito.organizacionId, ahora);
    return comoSalon(await repoSalon.leerSalon(tx, ambito.organizacionId, sucursalId, hoy));
  },
});
