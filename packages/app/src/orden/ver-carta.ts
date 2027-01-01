import { repoCarta } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_COCINA, DEL_PISO } from '../mesas/roles.ts';

const QUIENES = [...new Set([...DEL_PISO, ...DE_LA_COCINA])];
const entrada = z.object({ donde: z.enum(['orden', 'llevar']).default('orden') });

/** La carta con sus opciones y lo que se agotó hoy: la de Orden o, si se pide, la de los pedidos para llevar. Sólo lee. */
export const verCarta = definirComando({
  nombre: 'carta.ver',
  entidad: 'producto',
  escribe: false,
  roles: QUIENES,
  entrada,
  ejecutar: async ({ tx, ambito, ahora }: Contexto, { donde }) =>
    repoCarta.leerCarta(tx, ambito.organizacionId, ahora, donde),
});

/** Sólo su versión, para quien ya la tiene y pregunta si cambió. */
export const versionDeLaCarta = definirComando({
  nombre: 'carta.version',
  entidad: 'producto',
  escribe: false,
  roles: QUIENES,
  entrada,
  ejecutar: async ({ tx, ambito, ahora }: Contexto, { donde }) =>
    repoCarta.versionDeCarta(tx, ambito.organizacionId, ahora, donde),
});
