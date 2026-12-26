import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { centavosEntrada, id } from '../entradas.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { exigirQuienCobra } from './quien-cobra.ts';
import { referenciaEntrada } from './tarjeta-no-paso.ts';

/**
 * El aparato avisa que mandó una tarjeta a la terminal. No mueve dinero ni cambia la cuenta: mientras no entre su cobro ni
 * alguien firme que no pasó, el corte la enseña pendiente. Puede llegar tarde o dos veces, y da lo mismo.
 */
export const tarjetaEnTerminal = definirComando({
  nombre: 'cuenta.tarjeta_en_terminal',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id, referencia: referenciaEntrada, montoCentavos: centavosEntrada }),
  ejecutar: async (ctx: Contexto, { cuentaId, referencia, montoCentavos }): Promise<{ readonly referencia: string }> => {
    const { ajustes } = await apartarCuenta(ctx, cuentaId);
    exigirQuienCobra(ajustes, ctx.ambito.rol);
    ctx.auditar({
      entidadId: cuentaId,
      payload: { referencia, montoCentavos: String(montoCentavos), hora: ctx.ahora.toISOString() },
    });
    return { referencia };
  },
});
