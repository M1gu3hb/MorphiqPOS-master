import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoCuentas, repoReservas, repoSala } from '@morphiqpos/data';
import { exigirMesaDisponible } from '@morphiqpos/domain/sala';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id, personasEntrada } from '../entradas.ts';
import { apartarMesas, comoDeSala, grupoDe, principalDe, quien, type Contexto } from './apartar.ts';
import { DEL_PISO } from './roles.ts';

export interface MesaAbierta {
  readonly cuentaId: string;
  readonly mesaId: string;
}

/**
 * Sienta gente en una mesa libre o reservada y le abre su cuenta. En un grupo de mesas vacías, la abre
 * para todo el grupo. No revisa cuántos caben: la gente se aprieta, y eso lo decide quien los sienta.
 */
export const abrirMesa = definirComando({
  nombre: 'mesa.abrir',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({ mesaId: id, personas: personasEntrada }),
  ejecutar: async (ctx: Contexto, { mesaId, personas }): Promise<MesaAbierta> => {
    const { tx, ambito, ahora } = ctx;
    const { mesas, ajustes } = await apartarMesas(ctx, [mesaId]);
    const principal = principalDe(mesas, mesaId);
    if (principal.cuentaId !== null) {
      throw new ErrorDominio(
        CODIGOS_ERROR.MESA_YA_ABIERTA,
        `La mesa ${String(principal.numero)} ya la abrió alguien más.`,
        { cuentaId: principal.cuentaId },
      );
    }
    const grupo = grupoDe(mesas, principal);
    for (const mesa of grupo) {
      // La reserva no estorba: es a quien se está sentando.
      exigirMesaDisponible({ ...comoDeSala(mesa), reserva: null }, 0, ajustes.hoy);
    }

    const reserva = grupo.find((mesa) => mesa.reserva !== null)?.reserva ?? null;
    const unionId = await repoSala.unionAbierta(tx, ambito.organizacionId, principal.id);
    const cuentaId = await repoCuentas.crearCuenta(tx, {
      organizacionId: ambito.organizacionId,
      sucursalId: principal.sucursalId,
      terminalId: ambito.terminalId,
      mesaId: principal.id,
      personas,
      atiendeId: ambito.empleoId,
      nombre: reserva?.nombre ?? null,
      unionId,
      iva: ajustes.impuesto,
      ahora,
    });
    if (unionId !== null) {
      await repoSala.ponerCuentaALaUnion(tx, ambito.organizacionId, unionId, cuentaId);
    }
    await ctx.paso('ocupar_mesa', async () => {
      for (const mesa of grupo) {
        await repoSala.escribirMesa(
          tx,
          mesa,
          {
            estado: 'esperando_orden',
            cuentaId: mesa.id === principal.id ? cuentaId : null,
            personas: mesa.id === principal.id ? personas : 0,
            ocupadaDesde: ahora,
            atiendeId: ambito.empleoId,
          },
          quien(ctx),
        );
        if (mesa.reserva !== null) {
          await repoReservas.cerrar(tx, ambito.organizacionId, mesa.reserva.id, 'sentada', ahora);
        }
      }
    });
    ctx.auditar({
      entidadId: principal.id,
      payload: { cuentaId, mesas: grupo.map((mesa) => mesa.numero), reserva: reserva?.id ?? null },
    });
    return { cuentaId, mesaId: principal.id };
  },
});
