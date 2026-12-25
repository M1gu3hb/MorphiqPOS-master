import type { HorarioDelNegocio } from '@morphiqpos/contracts';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { horarioEntrada } from '../reservas/ajustes.ts';
import { casaDe, guardar } from '../reservas/configurar.ts';

/** Los días y las horas en que abre, y los días que cierra. Es el mismo de las reservas en línea: ponerlo aquí no las abre. */
export const guardarHorario = definirComando({
  nombre: 'negocio.guardar_horario',
  entidad: 'sucursal',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada: z.object({ ...horarioEntrada, version: z.number().int().min(0) }),
  ejecutar: async (ctx: Contexto, { semana, cerrados, version }): Promise<HorarioDelNegocio> => {
    const casa = await casaDe(ctx);
    const queda = await guardar(ctx, casa, { ...casa.ajustes, semana, cerrados }, version);
    ctx.auditar({ entidadId: casa.donde.sucursalId, payload: { version: queda, dias: semana.filter((dia) => dia.length > 0).length } });
    return { semana, cerrados, version: queda };
  },
});
