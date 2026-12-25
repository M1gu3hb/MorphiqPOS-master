import { z } from 'zod';

import { id, personasEntrada } from '../entradas.ts';
import { acomodoEntrada, cuantasSillas } from './acomodo.ts';

/** Lo que se acepta en `guardar-mapa`. Los topes son para una petición descompuesta, no para un salón. */

const MAXIMO_DE_MESAS = 400;
const MAXIMO_DE_ZONAS = 60;
const MAXIMO_DE_PISOS = 20;
const NUMERO_MAXIMO = 9_999;

const nombre = z.string().trim().min(1).max(40);
const orden = z.number().int().min(0).max(1_000);

const piso = z.strictObject({ id, nombre, orden });
const zona = z.strictObject({ id, nombre, orden, pisoId: id.nullable() });
const mesa = z
  .strictObject({
    id,
    numero: z.number().int().min(1).max(NUMERO_MAXIMO),
    nombre: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .transform((texto) => (texto === '' ? null : texto)),
    zonaId: id.nullable(),
    capacidad: personasEntrada,
    forma: z.enum(['redonda', 'cuadrada', 'rectangular']),
    acomodo: acomodoEntrada,
    deFijoId: id.nullable().optional(),
  })
  .refine((una) => cuantasSillas(una.acomodo) === una.capacidad, 'Las sillas no suman su capacidad.');

/** Nada va dos veces, ni se guarda y se quita a la vez. */
function sinRepetir(
  llegan: readonly { readonly id: string }[] = [],
  seQuitan: readonly string[] = [],
): boolean {
  const ids = [...llegan.map((una) => una.id), ...seQuitan];
  return new Set(ids).size === ids.length;
}

export const entradaDelMapa = z
  .object({
    version: z.string().min(1).max(100),
    pisos: z.array(piso).max(MAXIMO_DE_PISOS).optional(),
    zonas: z.array(zona).max(MAXIMO_DE_ZONAS).optional(),
    mesas: z.array(mesa).max(MAXIMO_DE_MESAS).optional(),
    quitar: z
      .strictObject({
        pisos: z.array(id).max(MAXIMO_DE_PISOS).optional(),
        zonas: z.array(id).max(MAXIMO_DE_ZONAS).optional(),
        mesas: z.array(id).max(MAXIMO_DE_MESAS).optional(),
      })
      .optional(),
  })
  .refine(
    ({ pisos, zonas, mesas, quitar }) =>
      sinRepetir(pisos, quitar?.pisos) &&
      sinRepetir(zonas, quitar?.zonas) &&
      sinRepetir(mesas, quitar?.mesas),
    'Algo viene dos veces.',
  );

export type EntradaDelMapa = z.infer<typeof entradaDelMapa>;
