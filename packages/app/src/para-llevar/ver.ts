import type { ParaLlevarEnPantalla } from '@morphiqpos/contracts';
import { repoParaLlevar } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { comoSePago, comoVa } from './reglas.ts';

/** Los que faltan de cobrar o de entregar en esta sucursal. */
export const verParaLlevar = definirComando({
  nombre: 'para_llevar.ver',
  entidad: 'orden',
  escribe: false,
  roles: DEL_PISO,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<ParaLlevarEnPantalla> => {
    const { organizacionId } = ambito;
    const { hoy, zona } = await leerAjustes(tx, organizacionId, ahora);
    const donde = { organizacionId, sucursalId: sucursalDe(ambito), hoy, zona };
    const pedidos = await repoParaLlevar.pendientes(tx, donde);
    return {
      ahora: ahora.toISOString(),
      pedidos: pedidos.map(({ estadoDeLaCuenta, pendientes, renglones, sinMandar, ...pedido }) => ({
        ...pedido,
        estado: comoVa({ pendientes, renglones, sinMandar }),
        pago: comoSePago(estadoDeLaCuenta),
      })),
    };
  },
});
