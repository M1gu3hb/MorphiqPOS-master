import type { PedidoEntregado } from '@morphiqpos/contracts';
import { repoCocina } from '@morphiqpos/data';
import { z } from 'zod';

import { ponerAlDia } from '../cocina/al-dia.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { exigirParaLlevar, exigirQueSePuedaEntregar } from './reglas.ts';

/**
 * Se le dio al cliente lo que ya estaba listo. Lo que siga en el fuego se queda, hasta que salga. Sin nada
 * listo no es un error: fue un doble toque, o ya lo entregó otro aparato.
 */
export const entregarParaLlevar = definirComando({
  nombre: 'para_llevar.entregar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId }): Promise<PedidoEntregado> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { cuenta, mesas } = await apartarCuenta(ctx, cuentaId);
    exigirParaLlevar(cuenta);
    exigirQueSePuedaEntregar(cuenta);
    const platillos = await repoCocina.platillosDeLaCuenta(tx, organizacionId, cuentaId);
    const listos = platillos.filter(({ estado }) => estado === 'listo').map((platillo) => platillo.id);
    if (listos.length > 0) {
      await repoCocina.escribirPlatillos(tx, organizacionId, listos, 'entregado', ahora);
      await ponerAlDia(ctx, cuentaId, mesas);
    }
    ctx.auditar({ entidadId: cuentaId, payload: { platillos: listos } });
    return { cuentaId, entregados: listos.length };
  },
});
