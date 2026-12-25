import type { RegistrosParaExportar } from '@morphiqpos/contracts';
import { diaSiguiente } from '@morphiqpos/domain/tiempo';
import { z } from 'zod';

import { auditar } from '../auditoria.ts';
import { definirComando } from '../definicion.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { repositorio } from '../produccion.ts';
import { deFamilias, filtrar } from './filtrar.ts';
import { dondeLeer, filtrosEntrada, leerElDia } from './leer.ts';
import { sinMomento } from './ver-registros.ts';

const DIAS_COMO_MUCHO = 31;
const DIA_MS = 86_400_000;
const cuantosDias = (de: string, a: string) => (Date.parse(a) - Date.parse(de)) / DIA_MS + 1;

const ES = { nombre: 'registros.exportar', entidad: 'auditoria' } as const;

/**
 * Lo mismo que se está viendo, para una hoja de cálculo: un día por petición. Al empezar queda anotado quién lo sacó
 * y de qué días. No cambia nada, así que no pide clave de no repetir: repetirlo sólo lo vuelve a leer.
 */
export const exportarRegistros = definirComando({
  ...ES,
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z
    .object({
      ...filtrosEntrada,
      dia: z.iso.date(),
      hasta: z.iso.date().optional(),
      /** El que contestó como `sigue`. Sin él, empieza. */
      vaEn: z.iso.date().optional(),
    })
    .refine(({ dia, hasta = dia, vaEn = dia }) => dia <= vaEn && vaEn <= hasta, 'Esos días van al revés.')
    .refine(({ dia, hasta = dia }) => cuantosDias(dia, hasta) <= DIAS_COMO_MUCHO, 'Hasta 31 días a la vez.'),
  ejecutar: async (ctx: Contexto, { dia, hasta = dia, vaEn, ...filtros }): Promise<RegistrosParaExportar> => {
    if (vaEn === undefined) {
      await auditar(repositorio, ctx.tx, {
        definicion: ES,
        ambito: ctx.ambito,
        correlationId: ctx.correlationId,
        entidadId: null,
        payload: { resultado: 'ok', dia, hasta },
      });
    }
    const cual = vaEn ?? dia;
    const { hechos } = await leerElDia(ctx, await dondeLeer(ctx), cual);
    return {
      dia: cual,
      hechos: deFamilias(filtrar(hechos, filtros), filtros.familias).map(sinMomento).toReversed(),
      sigue: cual < hasta ? diaSiguiente(cual) : null,
    };
  },
});
