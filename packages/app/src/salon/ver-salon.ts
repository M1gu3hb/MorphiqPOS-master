import type { Salon } from '@morphiqpos/contracts';
import { repoPortalEnPiso, repoSalon, type Transaccion } from '@morphiqpos/data';
import { valeDesde } from '@morphiqpos/domain/portal';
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
    const { organizacionId } = ambito;
    const { hoy, portal } = await leerAjustes(tx, organizacionId, ahora);
    // Con lo que todavía no tiene mesas: así el plano se dibuja igual que en el editor.
    const salon = comoSalon(
      await repoSalon.leerSalon(tx, organizacionId, sucursalId, hoy, { conVacias: true, ahora }),
    );
    if (!portal.encendido) return salon;
    const llaman = await repoPortalEnPiso.leerLlamadas(
      tx,
      { organizacionId, sucursalId },
      valeDesde(ahora),
      ahora,
    );
    return { ...salon, mesas: salon.mesas.map((mesa) => ({ ...mesa, llamada: llaman.get(mesa.id) ?? null })) };
  },
});
