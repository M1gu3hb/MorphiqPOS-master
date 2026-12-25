import type { CocinaIgual, CocinaPorEstacion } from '@morphiqpos/contracts';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_COCINA } from '../mesas/roles.ts';
import { leerPantalla, siCambio } from './pantalla.ts';

/**
 * Lo que la cocina de esta sucursal tiene en curso, por pedidos completos. Con `estacionId`, los que tienen algo de esa
 * estación. Con la última `huella`, contesta sólo si cambió algo. Sólo lee.
 */
export const verCocina = definirComando({
  nombre: 'cocina.ver',
  entidad: 'comanda',
  escribe: false,
  roles: DE_LA_COCINA,
  modulo: 'cocina',
  entrada: z.object({ estacionId: id.optional(), huella: z.string().max(64).optional() }),
  ejecutar: async (ctx: Contexto, { estacionId, huella }): Promise<CocinaPorEstacion | CocinaIgual> => {
    const { tx, ahora, ambito } = ctx;
    const { organizacionId, empleoId: empleadoId } = ambito;
    const quien = { tx, ahora, organizacionId, sucursalId: sucursalDe(ambito), empleadoId };
    return siCambio(await leerPantalla(quien, estacionId ?? null), huella, ahora);
  },
});
