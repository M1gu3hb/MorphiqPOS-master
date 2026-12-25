import type { VentaEntera } from '@morphiqpos/contracts';
import { repoDevoluciones, repoOperaciones } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';
import { noSePuede } from './entrada.ts';
import { ventaEntera } from './venta-entera.ts';

/**
 * Lo de tarjeta o transferencia ya se regresó en la terminal o en el banco. El sistema no lo hace: aquí se dice quién
 * lo hizo y cuándo. Con `hecha: false` se corrige: todavía falta. Dos toques no cambian nada.
 */
export const terminalRegresada = definirComando({
  nombre: 'ventas.terminal_regresada',
  entidad: 'orden',
  escribe: true,
  roles: DE_LA_CAJA,
  entrada: z.object({ operacionId: id, hecha: z.boolean().default(true) }),
  ejecutar: async (ctx: Contexto, { operacionId, hecha }): Promise<VentaEntera> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const operacion = await repoOperaciones.apartarOperacion(tx, organizacionId, operacionId);
    if (operacion?.sucursalId !== sucursalDe(ambito) || operacion.cuentaId === null || operacion.deshecha) {
      throw noSePuede('Esa devolución ya no está.');
    }
    const regresadas = await repoDevoluciones.devolucionesDeLaOperacion(tx, organizacionId, operacionId);
    if (!regresadas.some((una) => una.porTerminal)) throw noSePuede('Eso no se regresó en la terminal ni en el banco.');
    await repoDevoluciones.anotarEnLaTerminal(tx, {
      organizacionId,
      operacionId,
      hecha: hecha ? { empleadoId: empleoId, ahora } : null,
    });
    ctx.auditar({ entidadId: operacion.cuentaId, payload: { operacionId, hecha } });
    return ventaEntera(ctx, operacion.cuentaId, await leerAjustes(tx, organizacionId, ahora), 'todas');
  },
});
