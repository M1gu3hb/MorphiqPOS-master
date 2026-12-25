import { z } from 'zod';

import { centavosEntrada } from '../entradas.ts';

const PIEZAS_MAXIMAS = 100_000;

/** Cuántas de cada denominación. */
export const piezasEntrada = z
  .array(
    z.strictObject({
      denominacionCentavos: centavosEntrada,
      piezas: z.number().int().min(0).max(PIEZAS_MAXIMAS),
    }),
  )
  .max(20);

/** Lo que llegó en vez de billetes. No se rechaza aquí: aquí no se sabe si el negocio los anota (`siSeAnota`). */
export const MAL_ESCRITOS = 'mal_escritos';

/** Con cuáles se movió ese dinero: lo que entró al cajón y lo que salió de él. Siempre se puede no decir. */
export const billetesEntrada = z
  .strictObject({ entran: piezasEntrada, salen: piezasEntrada })
  .nullish()
  .catch(MAL_ESCRITOS as never);

/** El fondo, billete por billete, si así se contó. */
export const fondoEnPiezasEntrada = piezasEntrada.nullish().catch(MAL_ESCRITOS as never);

/** Lo que se contó en un cajón, de un jalón o billete por billete. */
export const conteoEntrada = {
  contadoCentavos: centavosEntrada,
  /** Billete por billete, si así se contó. */
  piezas: piezasEntrada.optional(),
  /** Las monedas que se contaron juntas. */
  sueltoCentavos: centavosEntrada.optional(),
};
