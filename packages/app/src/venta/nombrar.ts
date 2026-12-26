import { CODIGOS_ERROR, ErrorDominio, type CuentaEnPantalla } from '@morphiqpos/contracts';
import { repoCuentas } from '@morphiqpos/data';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { nombreEntrada } from '../para-llevar/tomar.ts';
import { cuentaEnPantalla } from './ver-cuenta.ts';

/** A nombre de quién está la cuenta de una mesa. Nunca es obligatorio: sin él se cobra igual. En blanco se le quita. */
export const nombrarCuenta = definirComando({
  nombre: 'cuenta.nombrar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.strictObject({ cuentaId: id, nombre: nombreEntrada }),
  ejecutar: async (ctx: Contexto, { cuentaId, nombre }): Promise<CuentaEnPantalla> => {
    const { tx, ambito, ahora } = ctx;
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    if (cuenta.paraLlevar) {
      throw new ErrorDominio(
        CODIGOS_ERROR.TRANSICION_INVALIDA,
        'El nombre de un pedido para llevar se cambia en el pedido.',
      );
    }
    if (!cuentaPorCobrar(cuenta.estado)) {
      throw new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, 'Esa cuenta ya se cobró o se canceló.');
    }
    await repoCuentas.escribirCuenta(tx, ambito.organizacionId, cuentaId, { cliente_nombre: nombre }, ahora);
    // Que se cambió, sin decir cuál: el nombre se queda en su cuenta.
    ctx.auditar({ entidadId: cuentaId, payload: { entrada: { cuentaId }, conNombre: nombre !== null } });
    return cuentaEnPantalla(ctx, cuentaId, ajustes);
  },
});
