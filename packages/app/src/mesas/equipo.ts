import { repoSala } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from './apartar.ts';
import { sucursalDe } from './donde.ts';
import { DEL_PISO } from './roles.ts';

/** A quién se le puede pasar una mesa: quienes atienden el piso en esta sucursal. */
export const verEquipo = definirComando({
  nombre: 'equipo.ver',
  entidad: 'empleo',
  escribe: false,
  roles: DEL_PISO,
  entrada: z.object({}),
  ejecutar: async (ctx: Contexto) => {
    const { tx, ambito } = ctx;
    const equipo = await repoSala.equipoDelPiso(
      tx,
      ambito.organizacionId,
      sucursalDe(ambito),
      DEL_PISO,
    );
    return { equipo: equipo.map((uno) => ({ ...uno, eresTu: uno.id === ambito.empleoId })) };
  },
});
