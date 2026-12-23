import { z } from 'zod';

import { centavosEntrada } from '../entradas.ts';

const PIEZAS_MAXIMAS = 100_000;

/** Lo que se contó en un cajón, de un jalón o billete por billete. */
export const conteoEntrada = {
  contadoCentavos: centavosEntrada,
  /** Billete por billete, si así se contó. */
  piezas: z
    .array(
      z.strictObject({
        denominacionCentavos: centavosEntrada,
        piezas: z.number().int().min(0).max(PIEZAS_MAXIMAS),
      }),
    )
    .max(20)
    .optional(),
  /** Las monedas que se contaron juntas. */
  sueltoCentavos: centavosEntrada.optional(),
};
