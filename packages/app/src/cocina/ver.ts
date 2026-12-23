import { repoCocina } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_COCINA } from '../mesas/roles.ts';

/** Lo servido se sigue viendo un rato: por si hay que regresarlo. */
const SE_QUEDA_MS = 15 * 60_000;

/** Lo que la cocina de esta sucursal tiene en curso. Sólo lee. */
export const verCocina = definirComando({
  nombre: 'cocina.ver',
  entidad: 'comanda',
  escribe: false,
  roles: DE_LA_COCINA,
  modulo: 'cocina',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto) =>
    repoCocina.cocinaEnCurso(
      tx,
      ambito.organizacionId,
      sucursalDe(ambito),
      ambito.empleoId,
      new Date(ahora.getTime() - SE_QUEDA_MS),
    ),
});
