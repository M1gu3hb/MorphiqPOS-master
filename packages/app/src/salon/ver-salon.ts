import type { Salon } from '@morphiqpos/contracts';
import { repoSalon, type Transaccion } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando, type ContextoComando } from '../definicion.ts';
import { Rechazo } from '../fallos.ts';

/** Las mesas de la sucursal donde está quien pregunta. Sólo lee. */
export const verSalon = definirComando({
  nombre: 'salon.ver',
  entidad: 'mesa',
  escribe: false,
  roles: ['mesero', 'cajero', 'gerente', 'administrador', 'dueno'],
  modulo: 'mesas',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: ContextoComando<Transaccion>): Promise<Salon> => {
    // Un dueño con varias sucursales, en un aparato que todavía no es de ninguna.
    if (ambito.sucursalId === null) {
      throw new Rechazo('CONFLICTO_ESTADO', null, {
        codigo: 'CONFLICTO_ESTADO',
        mensaje: 'Este aparato todavía no es de ninguna sucursal.',
      });
    }
    return repoSalon.leerSalon(tx, ambito.organizacionId, ambito.sucursalId);
  },
});
