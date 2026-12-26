import type { CajaEnPantalla } from '@morphiqpos/contracts';
import { repoBilletes } from '@morphiqpos/data';
import { billetesCambiados, exigirQueHaya } from '@morphiqpos/domain/caja';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { elNegocioNo } from '../fallos.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';
import { billetesDeLaCaja } from './billetes.ts';
import { cajaEnPantalla, corteDe, seCuentaACiegas } from './corte.ts';
import { piezasEntrada } from './entradas.ts';
import { cajaPorMover } from './mover.ts';

/**
 * Un billete por otros: dan uno de $500 y se llevan cinco de $100. No mueve dinero, así que en su caja no pide PIN ni
 * cambia lo que debe haber: sólo dice de cuáles hay. Se deshace igual, al revés.
 */
export const cambiarBilletes = definirComando({
  nombre: 'caja.cambiar_billetes',
  entidad: 'sesion_caja',
  escribe: true,
  roles: DE_LA_CAJA,
  /** Sólo en la caja de otro aparato. */
  pideGerencia: true,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({
    cajaId: id.optional(),
    billetes: z.strictObject({ entran: piezasEntrada, salen: piezasEntrada }),
  }),
  ejecutar: async (ctx: Contexto, { cajaId, billetes: pedidos }): Promise<CajaEnPantalla> => {
    const { tx, ambito, ahora } = ctx;
    const ajustes = await leerAjustes(tx, ambito.organizacionId, ahora);
    if (!ajustes.venta.anotarBilletes) throw elNegocioNo('Aquí no se anota con qué billetes se paga.');
    const caja = await cajaPorMover(ctx, ajustes, cajaId);
    const billetes = billetesCambiados(pedidos);
    // A quien cuenta a ciegas no se le contesta: probando números sabría cuánto hay.
    if (!(await seCuentaACiegas(ctx, caja, ajustes))) {
      exigirQueHaya(billetes.salen, await billetesDeLaCaja(ctx, caja), (await corteDe(ctx, caja)).esperadoCentavos);
    }
    const cambioId = await repoBilletes.anotarCambio(tx, {
      organizacionId: ambito.organizacionId,
      cajaId: caja.id,
      billetes,
      empleadoId: ambito.empleoId,
      ahora,
    });
    ctx.auditar({ entidadId: caja.id, payload: { cambioId } });
    return cajaEnPantalla(ctx, caja, ajustes);
  },
});
