import { PAPELES_QUE_IMPRIME } from '@morphiqpos/contracts';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { cajaPorMover } from '../caja/mover.ts';
import { definirComando } from '../definicion.ts';
import { id, motivoEntrada } from '../entradas.ts';
import { instanteEntrada } from '../inventario/entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_CAJA, DEL_PISO } from '../mesas/roles.ts';

/** Lo que sólo el aparato sabe que pasó: abrió el cajón, o mandó un papel a la impresora. */

/**
 * Abrir el cajón sin cobrar. Se anota antes de abrirlo: el aparato lo abre cuando esto contesta que sí. Con la caja
 * abierta y su motivo. No mueve dinero: lo que se saque o se meta lleva su movimiento.
 */
export const abrirElCajon = definirComando({
  nombre: 'caja.abrir_cajon',
  entidad: 'sesion_caja',
  escribe: true,
  roles: DE_LA_CAJA,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({ cajaId: id.optional(), motivo: motivoEntrada }),
  ejecutar: async (ctx: Contexto, { cajaId, motivo }): Promise<null> => {
    const ajustes = await leerAjustes(ctx.tx, ctx.ambito.organizacionId, ctx.ahora);
    const caja = await cajaPorMover(ctx, ajustes, cajaId);
    ctx.auditar({ entidadId: caja.id, payload: { cajaId: caja.id, motivo } });
    return null;
  },
});

/** Salió, o no salió, un papel. Se manda después de intentarlo, también sin red: con la hora en que pasó. */
export const anotarImpresion = definirComando({
  nombre: 'aparato.imprimir',
  entidad: 'terminal',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({
    papel: z.enum(PAPELES_QUE_IMPRIME),
    salio: z.boolean(),
    /** Por qué no salió, como lo dijo la impresora. */
    motivo: z.string().trim().max(120).optional(),
    cuentaId: id.optional(),
    hechoEn: instanteEntrada,
  }),
  ejecutar: async (ctx: Contexto, { papel, salio, motivo, cuentaId }): Promise<null> => {
    ctx.auditar({
      entidadId: ctx.ambito.terminalId,
      payload: { papel, salio, motivo: motivo ?? null, cuentaId: cuentaId ?? null },
    });
    return Promise.resolve(null);
  },
});
