import { CODIGOS_ERROR, ErrorDominio, type CambioEnLaCuenta } from '@morphiqpos/contracts';
import type { repoCuentas } from '@morphiqpos/data';
import { cuentaPorCobrar, seAlcanzaADeshacer } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import type { Ajustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { comoQuedo, recalcularCuenta } from './recalcular.ts';
import { cambioEnLaCuenta } from './ver-cuenta.ts';

type Cuenta = Pick<repoCuentas.CuentaApartada, 'id' | 'descuento' | 'descuentoQuitado' | 'iva'>;

/** La cuenta con el descuento que se le acaba de quitar solo, para medirlo otra vez. Si ya no hay a cuál volver, igual. */
export function conElQueSeQuito<C extends Cuenta>(cuenta: C, { venta }: Ajustes, ahora: Date): C {
  const { descuento, descuentoQuitado: quitado } = cuenta;
  const vuelve =
    descuento === null &&
    quitado !== null &&
    venta.descuentosActivos &&
    seAlcanzaADeshacer(quitado.en, ahora);
  if (!vuelve) return cuenta;
  const { descuento: suyo } = quitado;
  // El de monto vuelve por todo lo que vale o no vuelve: no se recorta.
  return { ...cuenta, descuento: { ...suyo, montoCentavos: suyo.tipo === 'monto' ? suyo.valor : suyo.montoCentavos } };
}

const noVuelve = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.DESCUENTO_INVALIDO, mensaje);

/**
 * El mismo descuento que se quitó solo, después de deshacer lo que bajó la cuenta: agregar otra vez lo que se había
 * quitado sin mandar, o ya no regalarlo. Es el que ya se había autorizado, así que no pide PIN; si no cabe, no vuelve.
 */
export const regresarDescuento = definirComando({
  nombre: 'cuenta.regresar_descuento',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId }): Promise<CambioEnLaCuenta> => {
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    if (!cuentaPorCobrar(cuenta.estado)) {
      throw new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, 'Esa cuenta ya se cobró o se canceló.');
    }
    const conEl = conElQueSeQuito(cuenta, ajustes, ctx.ahora);
    if (conEl === cuenta) throw noVuelve('Ya no hay un descuento que regresar.');
    const recalculada = await recalcularCuenta(ctx, conEl, ajustes);
    if (recalculada.descuentoQuitado !== null) {
      throw noVuelve('Con la cuenta como está, ese descuento ya no cabe. Ponlo otra vez.');
    }
    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        regresado: conEl.descuento && { tipo: conEl.descuento.tipo, valor: String(conEl.descuento.valor) },
        ...comoQuedo(recalculada),
      },
    });
    return cambioEnLaCuenta(ctx, cuentaId, ajustes, recalculada);
  },
});
