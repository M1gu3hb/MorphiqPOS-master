import { ROLES } from '@morphiqpos/contracts';
import { repoComandos } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from './definicion.ts';
import { Rechazo } from './fallos.ts';
import type { Contexto } from './mesas/apartar.ts';

/**
 * ¿Sí pasó? La pantalla mandó algo y se quedó sin respuesta: pregunta con la misma clave antes de ofrecer
 * repetirlo. No hace nada ni enseña lo que se contestó: para eso se manda otra vez con su clave.
 */
export const verIntento = definirComando({
  nombre: 'intento.ver',
  entidad: 'comando',
  escribe: false,
  roles: ROLES,
  entrada: z.object({
    /** El nombre de la acción, como `caja.abrir`. */
    comando: z.string().regex(/^[a-z][a-z_]*\.[a-z][a-z_]*$/).max(80),
    clave: z.string().min(8).max(200),
  }),
  ejecutar: async (
    { tx, ambito, correlationId }: Contexto,
    { comando, clave },
  ): Promise<{ readonly paso: boolean }> => {
    const como = await repoComandos.preguntarPorLaClave(tx, {
      organizacionId: ambito.organizacionId,
      comando,
      idempotencyKey: clave,
      identidadId: ambito.identidadId,
      correlationId,
    });
    if (como === 'ocupada') throw new Rechazo('COMANDO_EN_CURSO', null);
    if (como === 'ajena') throw new Rechazo('NO_ENCONTRADO', null);
    return { paso: como === 'terminada' };
  },
});
