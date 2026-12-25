import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoCocina, repoCuentas, repoSala } from '@morphiqpos/data';
import { atiendeElPiso } from '@morphiqpos/domain';
import { exigirMesaDisponible } from '@morphiqpos/domain/sala';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { hoyEnLinea } from '../reservas/estorba.ts';
import {
  apartarCuenta,
  apartarMesas,
  comoDeSala,
  cuentaNoEncontrada,
  grupoDe,
  mesaMovida,
  mesaNoEncontrada,
  principalDe,
  quien,
  type Contexto,
} from './apartar.ts';
import { seguirLaCuenta } from '../portal/seguir.ts';
import { DEL_PISO } from './roles.ts';

/** Pasa a la gente y su cuenta a una mesa libre. La que dejan queda por limpiar. */
export const cambiarDeMesa = definirComando({
  nombre: 'mesa.cambiar',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { cuentaId: 'ordenes', mesaId: 'mesas' },
  entrada: z.object({ cuentaId: id, mesaId: id, aunqueReservada: z.literal(true).optional() }),
  ejecutar: async (ctx: Contexto, { cuentaId, mesaId, aunqueReservada }): Promise<{ readonly mesaId: string }> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const [deId] = await repoSala.mesasDeLaCuenta(tx, organizacionId, cuentaId);
    if (deId === undefined) throw cuentaNoEncontrada();
    const enLinea = aunqueReservada === true ? null : await hoyEnLinea(ctx, mesaId);
    const { mesas, ajustes } = await apartarMesas(ctx, [deId, mesaId]);
    const origen = principalDe(mesas, deId);
    if (origen.cuentaId !== cuentaId) throw mesaMovida();
    if (grupoDe(mesas, origen).length > 1) {
      throw new ErrorDominio(
        CODIGOS_ERROR.UNION_DE_MESAS_INVALIDA,
        'Están en mesas unidas: sepáralas antes de cambiarlas.',
      );
    }
    const destino = principalDe(mesas, mesaId);
    if (destino.id === origen.id) {
      // Un doble toque: ya están ahí.
      ctx.auditar({ entidadId: origen.id, payload: { cuentaId, de: origen.numero, a: origen.numero } });
      return { mesaId: origen.id };
    }
    if (destino.sucursalId !== origen.sucursalId) throw mesaNoEncontrada();
    if (grupoDe(mesas, destino).length > 1) {
      throw new ErrorDominio(
        CODIGOS_ERROR.UNION_DE_MESAS_INVALIDA,
        'Esa mesa está unida a otra: sepárala antes.',
      );
    }
    exigirMesaDisponible(comoDeSala(destino), 0, ajustes.hoy);
    enLinea?.(destino.id, { personas: origen.personas });

    const { estado, personas, ocupadaDesde, atiendeId } = origen;
    await repoSala.escribirMesa(
      tx,
      origen,
      { estado: 'limpieza', cuentaId: null, personas: 0, ocupadaDesde: null, atiendeId: null },
      quien(ctx),
    );
    await repoSala.escribirMesa(
      tx,
      destino,
      { estado, cuentaId, personas, ocupadaDesde, atiendeId },
      quien(ctx),
    );
    await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, { mesa_id: destino.id }, ahora);
    await repoCocina.cambiarDeMesa(tx, organizacionId, cuentaId, destino.id, ahora);
    await repoSala.anotarMovimiento(
      tx,
      {
        sucursalId: origen.sucursalId,
        tipo: 'cambio_mesa',
        cuentaId,
        mesaOrigenId: origen.id,
        mesaDestinoId: destino.id,
        lineas: [{ de: origen.numero, a: destino.numero }],
      },
      quien(ctx),
    );
    await seguirLaCuenta(ctx, ajustes, {
      cuentas: [cuentaId],
      mesas: [destino.id],
      hacia: { cuentaId, mesaId: destino.id, sucursalId: destino.sucursalId },
      dice: 'mudada',
    });
    ctx.auditar({
      entidadId: destino.id,
      payload: { cuentaId, de: origen.numero, a: destino.numero },
    });
    return { mesaId: destino.id };
  },
});

/** Pasa la mesa a otra persona del piso, con lo que falte por servir. */
export const pasarMesa = definirComando({
  nombre: 'mesa.pasar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { cuentaId: 'ordenes', meseroId: 'empleos' },
  entrada: z.object({ cuentaId: id, meseroId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId, meseroId }): Promise<{ readonly cuentaId: string }> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { cuenta, mesas } = await apartarCuenta(ctx, cuentaId);
    if (mesas.length === 0) throw cuentaNoEncontrada();
    const entra = await repoSala.empleoActivo(tx, organizacionId, meseroId);
    const esDeAqui = entra?.sucursalId === null || entra?.sucursalId === cuenta.sucursalId;
    if (entra === null || !esDeAqui || !atiendeElPiso(entra.rol)) {
      throw new ErrorDominio(
        CODIGOS_ERROR.ACCESO_NO_ENCONTRADO,
        'Esa persona no puede atender mesas aquí.',
      );
    }
    if (cuenta.atiendeId !== meseroId) {
      const sale = cuenta.atiendeId ?? meseroId;
      await repoSala.relevar(tx, cuenta, sale, meseroId, quien(ctx));
      const cambio = { empleado_atiende_id: meseroId };
      await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, cambio, ahora);
      for (const mesa of mesas) {
        await repoSala.escribirMesa(tx, mesa, { atiendeId: meseroId }, quien(ctx));
      }
      await repoCocina.cambiarDeResponsable(tx, organizacionId, cuentaId, meseroId, ahora);
    }
    ctx.auditar({ entidadId: cuentaId, payload: { de: cuenta.atiendeId, a: meseroId } });
    return { cuentaId };
  },
});
