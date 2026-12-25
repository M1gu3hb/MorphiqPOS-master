import { isDeepStrictEqual } from 'node:util';

import type { repoAjustes } from '@morphiqpos/data';
import { z } from 'zod';

/**
 * Ajustes que varias personas cambian a la vez, por partes. Cada parte anota en qué versión cambió y quién fue: si dos
 * cambiaron cosas distintas valen las dos, y sólo choca quien toca lo mismo sin haber visto lo del otro.
 */

const quienYCuando = z.object({ de: z.string(), cuando: z.string() });

/** Dañado, se empieza de nuevo: a lo más, alguien no se entera de que otro cambió lo mismo. */
export const historialGuardado = z
  .object({
    version: z.number().int().min(0),
    desde: z.record(z.string(), z.object({ version: z.number().int(), de: z.string() })),
    ultimo: quienYCuando.nullable(),
  })
  .catch({ version: 0, desde: {}, ultimo: null });
export type Historial = z.output<typeof historialGuardado>;

export const SIN_CAMBIOS: Historial = { version: 0, desde: {}, ultimo: null };

/** De lo que se va a cambiar, lo que otro ya cambió después de la versión que se vio. */
export const loQueChoca = (
  { desde }: Historial,
  vista: number,
  partes: readonly string[],
): readonly string[] => partes.filter((parte) => (desde[parte]?.version ?? 0) > vista);

export function alCambiar(
  hay: Historial,
  partes: readonly string[],
  ultimo: z.output<typeof quienYCuando>,
): Historial {
  const version = hay.version + 1;
  const nuevas = Object.fromEntries(partes.map((parte) => [parte, { version, de: ultimo.de }]));
  return { version, desde: { ...hay.desde, ...nuevas }, ultimo };
}

/** De lo que trae un cambio, lo que de verdad es distinto. La base devuelve las claves en otro orden: eso no cuenta. */
export const partesDistintas = (antes: object, cambio: object): readonly string[] => {
  const habia = new Map(Object.entries(antes));
  return Object.entries(cambio).flatMap(([cual, valor]) =>
    isDeepStrictEqual(habia.get(cual), valor) ? [] : [cual],
  );
};

type SinHuecos<T> = { [K in keyof T]: Exclude<T[K], undefined> };
/** Sin lo que no viene, para no confundir «no lo toqué» con «lo dejé vacío». */
export const sinHuecos = <T extends object>(cambio: T): SinHuecos<T> =>
  Object.fromEntries(Object.entries(cambio).filter(([, valor]) => valor !== undefined)) as SinHuecos<T>;

export const comoAjuste = (valor: object): repoAjustes.Ajuste => valor as repoAjustes.Ajuste;
