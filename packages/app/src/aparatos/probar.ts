import { CODIGOS_ERROR, ErrorDominio, LO_QUE_SE_PRUEBA } from '@morphiqpos/contracts';
import { repoAparatos } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { apartar, COMUN } from './cambiar.ts';
import { leerConectado } from './entradas.ts';

/**
 * Probar la impresora o el cajón de otro aparato. Se le deja encargado: él lo recoge con `mi-aparato`, lo hace y contesta con
 * `cuento-lo-mio`. Abrir el cajón de otro lleva el PIN de gerencia siempre: ahí hay dinero, y puede no haber nadie enfrente.
 */
export const pedirPrueba = definirComando({
  ...COMUN,
  nombre: 'aparato.probar',
  pideGerencia: true,
  entrada: z.object({ aparatoId: id, que: z.enum(LO_QUE_SE_PRUEBA) }),
  ejecutar: async (ctx: Contexto, { aparatoId, que }): Promise<{ readonly cuando: string }> => {
    const { tx, ahora } = ctx;
    if (que === 'cajon') exigirPermiso(ctx, 'con_pin');
    const suyo = await apartar(ctx, aparatoId);
    const tiene = leerConectado(suyo.conectado);
    if (que === 'cajon' ? tiene?.cajon !== true : (tiene?.impresora ?? null) === null) {
      throw new ErrorDominio(
        CODIGOS_ERROR.CONFIGURACION_CONFLICTO,
        `${suyo.nombre} no tiene ${que === 'cajon' ? 'cajón' : 'impresora'}.`,
      );
    }
    await repoAparatos.pedirPrueba(tx, aparatoId, que, ahora);
    ctx.auditar({ entidadId: aparatoId, payload: { nombre: suyo.nombre, que } });
    return { cuando: ahora.toISOString() };
  },
});
