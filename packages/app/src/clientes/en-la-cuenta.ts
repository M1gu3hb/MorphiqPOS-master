import { CODIGOS_ERROR, ErrorDominio, type CuentaEnPantalla } from '@morphiqpos/contracts';
import { repoClientes, repoCuentas } from '@morphiqpos/data';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { cuentaEnPantalla } from '../venta/ver-cuenta.ts';
import { aunqueYaEste, clienteNoEncontrado, darDeAlta, nombreDeCliente, notaDeCliente, telefonoDeCliente } from './datos.ts';
import { altaConTelefono } from './telefonos-de-nadie.ts';

/** De qué cliente es la cuenta de una mesa. Nunca es obligatorio, y se cambia hasta que se cobra. */

const COMUN = { entidad: 'orden', escribe: true, roles: DEL_PISO, sucursal: { cuentaId: 'ordenes' } } as const;

async function apartarLaDeUnaMesa(ctx: Contexto, cuentaId: string) {
  const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
  if (cuenta.paraLlevar) {
    throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, 'Un pedido para llevar ya dice a nombre de quién es.');
  }
  if (!cuentaPorCobrar(cuenta.estado)) {
    throw new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, 'Esa cuenta ya se cobró o se canceló.');
  }
  return ajustes;
}

/** Lo pone, lo cambia o, con nulo, lo quita. */
export const ponerCliente = definirComando({
  ...COMUN,
  nombre: 'cuenta.poner_cliente',
  entrada: z.object({ cuentaId: id, clienteId: id.nullable() }),
  ejecutar: async (ctx: Contexto, { cuentaId, clienteId }): Promise<CuentaEnPantalla> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const ajustes = await apartarLaDeUnaMesa(ctx, cuentaId);
    if (clienteId !== null && !(await repoClientes.sigue(tx, organizacionId, clienteId))) throw clienteNoEncontrado();
    await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, { cliente_id: clienteId }, ahora);
    ctx.auditar({ entidadId: cuentaId, payload: { entrada: { cuentaId }, conCliente: clienteId !== null } });
    return cuentaEnPantalla(ctx, cuentaId, ajustes);
  },
});

/** Uno que viene por primera vez: se da de alta y queda en la cuenta, las dos cosas o ninguna. */
export const ponerClienteNuevo = definirComando({
  ...COMUN,
  nombre: 'cuenta.cliente_nuevo',
  tope: { intentos: 30, ventanaSegundos: 60 },
  entrada: z.object({
    cuentaId: id,
    nombre: nombreDeCliente,
    telefono: telefonoDeCliente.default(null),
    nota: notaDeCliente.default(null),
    aunqueYaEste,
  }),
  ejecutar: async (ctx: Contexto, { cuentaId, ...nuevo }): Promise<CuentaEnPantalla> => {
    const { tx, ambito, ahora } = ctx;
    const ajustes = await apartarLaDeUnaMesa(ctx, cuentaId);
    const alta = () => darDeAlta(ctx, nuevo);
    // Sin teléfono, o sabiendo ya que es de otro, no se averigua nada.
    const clienteId = await (nuevo.telefono === null || nuevo.aunqueYaEste === true ? alta() : altaConTelefono(ctx, alta));
    await repoCuentas.escribirCuenta(tx, ambito.organizacionId, cuentaId, { cliente_id: clienteId }, ahora);
    ctx.auditar({ entidadId: cuentaId, payload: { entrada: { cuentaId }, conCliente: true } });
    return cuentaEnPantalla(ctx, cuentaId, ajustes);
  },
});
