import { type PlatillosDeVarias } from '@morphiqpos/contracts';
import { repoCocina } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando, type ContextoComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_COCINA } from '../mesas/roles.ts';
import { moverVarias, regresarVarias, type Hecho } from './mover-varias.ts';

export const idsDePlatillos = z.array(id).min(1).max(200);
/** Cuándo se tocó de verdad, si no había red. */
export const hechoEnEntrada = z.iso.datetime().nullish();
const MUCHAS_CUENTAS = 60;

/** Lo que cambió, cuenta por cuenta. De una sola, el rastro queda en ella. */
function anotar<TX>({ auditar }: ContextoComando<TX>, { cambios, ...hecho }: Hecho): PlatillosDeVarias {
  const [primera] = cambios;
  auditar({
    entidadId: cambios.length === 1 && primera !== undefined ? primera.cuentaId : null,
    payload: { cambios },
  });
  return hecho;
}

/**
 * Adelanta platillos: se empiezan, salen o se sirven. Un toque repetido no los regresa. Pueden ser de varias mesas; en cada
 * una, todos o ninguno, y la que no se puede no detiene a las demás. Si no se pudo en ninguna, es un rechazo.
 */
export const moverPlatillos = definirComando({
  nombre: 'cocina.mover',
  entidad: 'orden',
  escribe: true,
  roles: DE_LA_COCINA,
  modulo: 'cocina',
  sucursal: { 'platillos[].cuentaId': 'ordenes', 'platillos[].ids[]': 'comanda_items' },
  entrada: z.object({
    platillos: z
      .array(z.object({ cuentaId: id, ids: idsDePlatillos }))
      .min(1)
      .max(MUCHAS_CUENTAS),
    hacia: z.enum(['en_preparacion', 'listo', 'entregado']),
    hechoEn: hechoEnEntrada,
  }),
  ejecutar: async (ctx: Contexto, { platillos, hacia, hechoEn }) =>
    anotar(ctx, await moverVarias(ctx, platillos, hacia, hechoEn)),
});

/** Regresa platillos a la cocina: salieron por error o la mesa los devolvió. */
export const regresarPlatillos = definirComando({
  nombre: 'cocina.regresar',
  entidad: 'orden',
  escribe: true,
  roles: DE_LA_COCINA,
  modulo: 'cocina',
  sucursal: { cuentaId: 'ordenes', 'platillos[]': 'comanda_items' },
  entrada: z.object({ cuentaId: id, platillos: idsDePlatillos }),
  ejecutar: async (ctx: Contexto, { cuentaId, platillos }) =>
    anotar(ctx, await regresarVarias(ctx, [{ cuentaId, ids: platillos }])),
});

/** «Enterado»: la cocina ya sabe que se cancelaron y se quitan de su pantalla. Repetirlo no hace nada. */
export const verCancelacion = definirComando({
  nombre: 'cocina.enterado',
  entidad: 'comanda',
  escribe: true,
  roles: DE_LA_COCINA,
  modulo: 'cocina',
  sucursal: { 'platillos[]': 'comanda_items' },
  entrada: z.object({ platillos: idsDePlatillos }),
  ejecutar: async (ctx: Contexto, { platillos }): Promise<{ readonly vistos: readonly string[] }> => {
    const { organizacionId, empleoId } = ctx.ambito;
    const vistos = await repoCocina.marcarCancelacionVista(
      ctx.tx,
      organizacionId,
      [...new Set(platillos)],
      empleoId,
      ctx.ahora,
    );
    ctx.auditar({ entidadId: null, payload: { vistos } });
    return { vistos };
  },
});
