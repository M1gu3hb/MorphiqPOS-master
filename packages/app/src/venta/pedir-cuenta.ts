import { CODIGOS_ERROR, ErrorDominio, type CuentaEnPantalla } from '@morphiqpos/contracts';
import { repoCuentas, repoRenglones, repoSala } from '@morphiqpos/data';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { ponerAlDia } from '../cocina/al-dia.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarCuenta, quien, type Contexto, type CuentaConSusMesas } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { cuentaEnPantalla } from './ver-cuenta.ts';

/**
 * Que la cuenta se pueda cobrar: con algo que cobrar y sin nada que se haya quedado sin mandar. Lo que
 * está en la cocina no estorba: eso se avisa en la pantalla.
 *
 * `esperaACocina`: lo de para llevar que se abona, y no sale hasta quedar pagado.
 */
export function exigirCuentaCobrable(
  renglones: readonly repoRenglones.Renglon[],
  esperaACocina = false,
): void {
  const vivos = renglones.filter((renglon) => !renglon.anulada);
  if (vivos.length === 0) {
    throw new ErrorDominio(CODIGOS_ERROR.ORDEN_VACIA, 'Esa cuenta no tiene nada que cobrar.');
  }
  const sinMandar = vivos.filter((renglon) => !renglon.enviado);
  if (sinMandar.length > 0 && !esperaACocina) {
    throw new ErrorDominio(
      CODIGOS_ERROR.CUENTA_CON_PENDIENTES,
      'Hay platillos sin mandar a cocina: mándalos o quítalos.',
      { sinMandar: sinMandar.length },
    );
  }
}

async function exigirAbierta(ctx: Contexto, cuentaId: string): Promise<CuentaConSusMesas> {
  const apartada = await apartarCuenta(ctx, cuentaId);
  if (!cuentaPorCobrar(apartada.cuenta.estado)) {
    throw new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, 'Esa cuenta ya se cobró o se canceló.');
  }
  return apartada;
}

async function marcarPedida(ctx: Contexto, { cuenta, mesas }: CuentaConSusMesas, llevada: boolean) {
  const { tx, ambito, ahora } = ctx;
  const renglones = await repoRenglones.leerRenglones(tx, ambito.organizacionId, cuenta.id);
  exigirCuentaCobrable(renglones);
  await repoCuentas.pedirCuenta(tx, ambito.organizacionId, cuenta.id, llevada, ahora);
  for (const mesa of mesas) {
    await repoSala.escribirMesa(tx, mesa, { estado: 'cuenta_solicitada' }, quien(ctx));
  }
}

/** La mesa pidió la cuenta, o se arrepintió y sigue. */
export const pedirCuenta = definirComando({
  nombre: 'cuenta.pedir',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id, pedida: z.boolean().default(true) }),
  ejecutar: async (ctx: Contexto, { cuentaId, pedida }): Promise<CuentaEnPantalla> => {
    const apartada = await exigirAbierta(ctx, cuentaId);
    if (pedida) await marcarPedida(ctx, apartada, false);
    else if (apartada.cuenta.estado === 'cuenta_solicitada') {
      const { organizacionId } = ctx.ambito;
      const cambio = { estado: 'confirmada' };
      await repoCuentas.escribirCuenta(ctx.tx, organizacionId, cuentaId, cambio, ctx.ahora);
      await ponerAlDia(ctx, cuentaId, apartada.mesas, 'ocupada');
    }
    ctx.auditar({ entidadId: cuentaId, payload: { pedida } });
    return cuentaEnPantalla(ctx, cuentaId, apartada.ajustes);
  },
});

/** Se le lleva la cuenta a la mesa. Cuenta cuántas veces se imprimió. */
export const llevarCuenta = definirComando({
  nombre: 'cuenta.llevar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId }): Promise<CuentaEnPantalla> => {
    const apartada = await exigirAbierta(ctx, cuentaId);
    await marcarPedida(ctx, apartada, true);
    const cuenta = await cuentaEnPantalla(ctx, cuentaId, apartada.ajustes);
    ctx.auditar({
      entidadId: cuentaId,
      payload: { vez: cuenta.vecesImpresa, totalCentavos: cuenta.totalCentavos },
    });
    return cuenta;
  },
});
