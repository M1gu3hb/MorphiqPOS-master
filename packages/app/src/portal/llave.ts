import { createHash, randomBytes } from 'node:crypto';

import type { Cabeceras } from '../http/cabeceras.ts';
import { COOKIE_LUGAR, escribirCookie, leerCookie } from '../http/cookies.ts';

/**
 * La llave del lugar: dice qué teléfono es, y nada más. La hace el servidor al sentarse, va en una cookie que la página no
 * puede leer y aquí sólo se guarda su huella: con la base a la vista no se puede ser nadie.
 */
export const LLAVE = /^[\w-]{43}$/;
const DIA_SEGUNDOS = 24 * 60 * 60;

export interface LlaveNueva {
  readonly llave: string;
  readonly huella: string;
}

export const huellaDeLaLlave = (llave: string): string => createHash('sha256').update(llave).digest('hex');

export function nuevaLlave(): LlaveNueva {
  const llave = randomBytes(32).toString('base64url');
  return { llave, huella: huellaDeLaLlave(llave) };
}

/** La huella de la llave que trae. Nula si no trae o está mal escrita: ni se busca. */
export function huellaDelTelefono(cabeceras: Cabeceras, cookie = COOKIE_LUGAR): string | null {
  const llave = leerCookie(cabeceras.get('cookie'), cookie) ?? '';
  return LLAVE.test(llave) ? huellaDeLaLlave(llave) : null;
}

/** Vale un día: más que cualquier comida. Lo que de verdad la acaba es que se cierre su cuenta. */
export const cookieDelLugar = (llave: string, segura: boolean): string =>
  escribirCookie(COOKIE_LUGAR, llave, { maxEdadSegundos: DIA_SEGUNDOS, segura });
