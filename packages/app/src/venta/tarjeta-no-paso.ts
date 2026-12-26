import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoCobros } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { centavosEntrada, id } from '../entradas.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { exigirQuienCobra } from './quien-cobra.ts';

/** Con qué se reconoce un cobro de la terminal: la misma que viaja en su pago. */
export const referenciaEntrada = z.string().trim().min(1).max(80);

/**
 * Quien cobra dice que la tarjeta no pasó. No mueve dinero: queda escrito quién, cuándo y cuánto. Si el banco contesta
 * después que sí, ese pago ya no entra a la cuenta y queda por aclarar en el corte.
 */
export const tarjetaNoPaso = definirComando({
  nombre: 'cuenta.tarjeta_no_paso',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id, referencia: referenciaEntrada, montoCentavos: centavosEntrada }),
  ejecutar: async (ctx: Contexto, { cuentaId, referencia, montoCentavos }): Promise<{ readonly referencia: string }> => {
    const { organizacionId } = ctx.ambito;
    // Apartada: si el cobro va entrando en este momento, uno espera al otro.
    const { ajustes } = await apartarCuenta(ctx, cuentaId);
    exigirQuienCobra(ajustes, ctx.ambito.rol);
    if (await repoCobros.pagoConReferencia(ctx.tx, organizacionId, cuentaId, [referencia])) {
      throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, 'Ese cobro sí quedó en la cuenta.');
    }
    const yaEstaba = await repoCobros.seDijoQueNoPaso(ctx.tx, organizacionId, cuentaId, [referencia]);
    ctx.auditar({
      entidadId: cuentaId,
      payload: { referencia, montoCentavos: String(montoCentavos), yaEstaba, hora: ctx.ahora.toISOString() },
    });
    return { referencia };
  },
});

/** Lo que alguien ya firmó que no pasó no se le abona a la cuenta, aunque el banco diga después que sí. */
export async function exigirQueNoSeDijoQueNo(
  ctx: Contexto,
  cuentaId: string,
  pagos: readonly { readonly referencia?: string | undefined }[],
): Promise<void> {
  const referencias = pagos.flatMap(({ referencia }) => referencia ?? []);
  if (referencias.length === 0) return;
  if (await repoCobros.seDijoQueNoPaso(ctx.tx, ctx.ambito.organizacionId, cuentaId, referencias)) {
    throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, 'Ya se había dicho que esa tarjeta no pasó.');
  }
}
