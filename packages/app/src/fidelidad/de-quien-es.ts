import { repoFidelidad, repoPublico, type Transaccion } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { noSuma } from './no-suma.ts';

/** Quita quién era de la tarjeta y de los aparatos donde comprobó su teléfono. Contesta si seguía ahí. */
export async function borrarLoSuyo(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
  ahora: Date,
): Promise<boolean> {
  const suya = await repoFidelidad.apartarTarjeta(tx, organizacionId, tarjetaId);
  if (suya === null) return false;
  await repoPublico.olvidarTelefono(tx, organizacionId, suya.telefono, ahora);
  return repoFidelidad.borrarTarjeta(tx, organizacionId, tarjetaId, ahora);
}

/** Lo pidió su dueño en persona. Se va quién era y su código deja de servir; lo que pasó se queda, sin nombre. */
export const borrarTarjeta = definirComando({
  nombre: 'fidelidad.borrar_tarjeta',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada: z.object({ tarjeta: id }),
  ejecutar: async (ctx: Contexto, { tarjeta }): Promise<{ readonly tarjeta: string }> => {
    const { tx, ambito, ahora } = ctx;
    if (!(await borrarLoSuyo(tx, ambito.organizacionId, tarjeta, ahora))) throw noSuma('sin-tarjeta');
    ctx.auditar({ entidadId: tarjeta, payload: {} });
    return { tarjeta };
  },
});

/** Dice de quién del equipo es una tarjeta, para que no se la sume a sí mismo. Nulo: de nadie. */
export const ponerDelEquipo = definirComando({
  nombre: 'fidelidad.del_equipo',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DE_LA_DIRECCION,
  sucursal: { empleadoId: 'empleos' },
  entrada: z.object({ tarjeta: id, empleadoId: id.nullable() }),
  ejecutar: async (ctx: Contexto, { tarjeta, empleadoId }): Promise<{ readonly tarjeta: string }> => {
    const { tx, ambito } = ctx;
    if (!(await repoFidelidad.ponerDelEquipo(tx, ambito.organizacionId, tarjeta, empleadoId))) {
      throw noSuma('sin-tarjeta');
    }
    ctx.auditar({ entidadId: tarjeta, payload: {} });
    return { tarjeta };
  },
});
