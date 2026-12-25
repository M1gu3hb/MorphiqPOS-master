import { repoPortal } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarMesas, principalDe, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';

/**
 * Ya fui: la mesa deja de llamar. No manda nada: lo pedido se queda en su orden y sale con el siguiente envío. Si después de
 * lo que se vio entró otra cosa, sigue llamando.
 */
export const atenderMesa = definirComando({
  nombre: 'mesa.atender',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({
    mesaId: id,
    /** El `hasta` de la llamada que se vio. */
    hasta: z.iso.datetime(),
  }),
  ejecutar: async (ctx: Contexto, { mesaId, hasta }): Promise<{ readonly mesaId: string }> => {
    const { tx, ambito, ahora } = ctx;
    const { mesas } = await apartarMesas(ctx, [mesaId]);
    const principal = principalDe(mesas, mesaId);
    const { cuentaId } = principal;
    const [visita] = await repoPortal.apartarVisitasDe(
      tx,
      ambito.organizacionId,
      cuentaId === null
        ? { cuentas: [], mesas: [principal.id] }
        : { cuentas: [cuentaId], mesas: [] },
    );
    // Lo que todavía no pasa no se puede haber visto.
    const visto = new Date(Math.min(Date.parse(hasta), ahora.getTime()));
    if (visita !== undefined) {
      const { llamaEn, atendidaEn } = visita;
      await repoPortal.escribirVisita(tx, visita.id, {
        ...(llamaEn !== null && llamaEn <= visto && { llama_en: null }),
        ...((atendidaEn === null || atendidaEn < visto) && {
          atendida_en: visto,
          empleado_atendio_id: ambito.empleoId,
        }),
      });
    }
    ctx.auditar({
      entidadId: principal.id,
      payload: { cuentaId, hasta: visto.toISOString(), llamaba: visita?.llamaEn != null },
    });
    return { mesaId: principal.id };
  },
});
