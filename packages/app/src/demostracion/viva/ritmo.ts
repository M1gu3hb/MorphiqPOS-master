import { RITMOS_DE_DEMOSTRACION, type RitmoDeDemostracion } from '@morphiqpos/contracts';
import { repoDemostracion } from '@morphiqpos/data';
import { z } from 'zod';

import { DE_ADMINISTRACION } from '../../datos/ver.ts';
import { definirComando } from '../../definicion.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { apartarLaPareja } from './candado.ts';

/** Qué tan rápido se mueve. Se puede cambiar desde los dos lados: es de la pareja. */
export const cambiarRitmo = definirComando({
  nombre: 'demostracion.ritmo',
  entidad: 'demostracion',
  escribe: true,
  roles: DE_ADMINISTRACION,
  entrada: z.object({ ritmo: z.enum(RITMOS_DE_DEMOSTRACION) }),
  ejecutar: async (ctx: Contexto, { ritmo }): Promise<{ readonly ritmo: RitmoDeDemostracion }> => {
    const { tx, ambito } = ctx;
    const { esViva, parejaId } = await apartarLaPareja(ctx);
    const viva = esViva ? ambito.organizacionId : parejaId;
    const antes = await repoDemostracion.leerMarcha(tx, viva);
    // Lo que ya tenía su hora se queda; lo siguiente va al paso nuevo desde ahora.
    await repoDemostracion.escribirMarcha(tx, viva, { ritmo, siguiente_en: null });
    ctx.auditar({ entidadId: ambito.organizacionId, payload: { antes: antes?.ritmo ?? null, ritmo } });
    return { ritmo };
  },
});
