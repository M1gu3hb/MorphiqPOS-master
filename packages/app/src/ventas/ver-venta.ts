import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { exigirQueLaAbra } from './abrir.ts';
import { ventaEntera } from './venta-entera.ts';
import { alcanceDe } from './ver-ventas.ts';

/** Una venta completa. La que no saldría en su lista no existe para quien pregunta. */
export const verVenta = definirComando({
  nombre: 'ventas.ver_una',
  entidad: 'orden',
  escribe: false,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId }) => {
    const ajustes = await leerAjustes(ctx.tx, ctx.ambito.organizacionId, ctx.ahora);
    const entera = await ventaEntera(ctx, cuentaId, ajustes, alcanceDe(ctx.ambito.rol));
    await exigirQueLaAbra(ctx, ajustes, entera);
    return entera;
  },
});
