import type { ReglasDeCaja } from '@morphiqpos/contracts';
import { repoAjustes } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { centavosEntrada } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION, esDeLaDireccion } from '../mesas/roles.ts';
import {
  CLAVE_RETIRO,
  cocinaEntrada,
  comisionEntrada,
  comoSeGuardan,
  reglasEn,
} from './reglas-guardadas.ts';

/**
 * Cambia una regla o varias. Valen desde ese momento, también en las cajas ya abiertas. Hasta cuánto saca la caja,
 * quién paga y quién cancela piden el PIN de la dueña o de administración, aunque sea su sesión: son las que cuidan
 * el dinero.
 */
export const fijarReglas = definirComando({
  nombre: 'caja.fijar_reglas',
  entidad: 'configuracion',
  escribe: true,
  roles: DE_LA_DIRECCION,
  pideGerencia: true,
  entrada: z
    .strictObject({
      retiroCentavos: centavosEntrada.nullable(),
      pagan: z.enum(['ambos', 'caja', 'almacen', 'gerencia']),
      cancela: z.enum(['pin', 'gerencia']),
      cocina: cocinaEntrada,
      comision: comisionEntrada.nullable(),
      sale: z.enum(['ambos', 'papel', 'pdf']),
      costos: z.boolean(),
      aCiegas: z.boolean(),
    })
    .partial()
    .refine((e) => Object.keys(e).length > 0, 'Di qué regla cambia.'),
  ejecutar: async (ctx: Contexto, cambio): Promise<ReglasDeCaja> => {
    const { tx } = ctx;
    const { organizacionId } = ctx.ambito;
    const cuidaElDinero = [cambio.retiroCentavos, cambio.pagan, cambio.cancela].some((una) => una !== undefined);
    const autorizaId = cuidaElDinero ? exigirPermiso(ctx, 'con_pin', esDeLaDireccion) : null;
    const antes = reglasEn(await repoAjustes.leerValores(tx, organizacionId));
    await repoAjustes.guardarAjustes(tx, organizacionId, comoSeGuardan(cambio), [CLAVE_RETIRO]);
    const queda = reglasEn(await repoAjustes.leerValores(tx, organizacionId));
    const lasQueCambian = (reglas: ReglasDeCaja) =>
      Object.fromEntries(Object.entries(reglas).filter(([cual]) => cual in cambio));
    ctx.auditar({
      entidadId: organizacionId,
      payload: { antes: lasQueCambian(antes), despues: lasQueCambian(queda), autorizaId },
    });
    return queda;
  },
});
