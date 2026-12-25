import { CODIGOS_ERROR, ErrorDominio, type EnlacePublico } from '@morphiqpos/contracts';
import { repoPublico } from '@morphiqpos/data';
import { sirveEnlace } from '@morphiqpos/domain/publico';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';

export const verEnlace = definirComando({
  nombre: 'publico.enlace',
  entidad: 'enlace_publico',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: Contexto): Promise<EnlacePublico> => ({
    enlace: await repoPublico.leerEnlace(tx, ambito.organizacionId, sucursalDe(ambito)),
  }),
});

/** La dirección de esta sucursal. Las que ya tuvo siguen llevando aquí, y ninguna se le da a otro negocio. */
export const ponerEnlace = definirComando({
  nombre: 'publico.poner_enlace',
  entidad: 'enlace_publico',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada: z.object({ enlace: z.string().trim().toLowerCase().refine(sirveEnlace) }),
  ejecutar: async (ctx: Contexto, { enlace }): Promise<EnlacePublico> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const sucursalId = sucursalDe(ambito);
    if (!(await repoPublico.ponerEnlace(tx, { organizacionId, sucursalId, empleadoId: empleoId, enlace, ahora }))) {
      throw new ErrorDominio(CODIGOS_ERROR.ENLACE_OCUPADO, 'Esa dirección ya no está libre. Escoge otra.');
    }
    ctx.auditar({ entidadId: sucursalId, payload: { enlace } });
    return { enlace };
  },
});
