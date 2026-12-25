import { ROLES_CONSOLIDADOS, type CuantosHay, type DatosDelNegocio } from '@morphiqpos/contracts';
import { repoDatos } from '@morphiqpos/data';
import { SERIE_DE_CUENTAS } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { aNumero } from '../entradas.ts';
import { seDeshace } from '../inventario/operacion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';

/** Todo esto es de la dueña y de administración. */
export const DE_ADMINISTRACION = ROLES_CONSOLIDADOS;

/** Con qué número empiezan los tickets y los cortes. Lo guarda el motor de antes, y aquí se respeta. */
const PRIMER_FOLIO_MAXIMO = 99_999_999;
const primero = z.number().int().min(1).max(PRIMER_FOLIO_MAXIMO).catch(1);
const conFolios = z.object({ folios: z.object({ primerFolioDeCuentas: primero, primerFolioDeCortes: primero }) });

export function primerosFolios(valores: unknown): { readonly cuenta: number; readonly corte: number } {
  const leido = conFolios.safeParse(valores);
  if (!leido.success) return { cuenta: 1, corte: 1 };
  const { primerFolioDeCuentas: cuenta, primerFolioDeCortes: corte } = leido.data.folios;
  return { cuenta, corte };
}

export const verDatos = definirComando({
  nombre: 'datos.ver',
  entidad: 'organizacion',
  escribe: false,
  roles: DE_ADMINISTRACION,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: Contexto): Promise<DatosDelNegocio> => {
    const { organizacionId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const { nombre, desde } = await repoDatos.leerNegocio(tx, organizacionId);
    const { cajas, ...hay } = await repoDatos.contarDatos(tx, organizacionId);
    const sigue = await repoDatos.folioQueSigue(tx, organizacionId, sucursalId, SERIE_DE_CUENTAS);
    const traida = await repoDatos.ultimaTraida(tx, organizacionId, sucursalId);
    return {
      nombre,
      hay: hay satisfies CuantosHay,
      enCeros: hay.ventas + hay.abiertas + cajas === 0,
      siguiente: sigue === null ? 1 : aNumero(sigue),
      desde: desde?.toISOString() ?? null,
      traida:
        traida === null || traida.deshecha
          ? null
          : { operacionId: traida.id, deshacer: seDeshace('precios', traida.llegoEn) },
    };
  },
});
