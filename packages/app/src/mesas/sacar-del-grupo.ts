import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoSala } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarMesas, grupoDe, principalDe, quien, type Contexto } from './apartar.ts';
import { DEL_PISO } from './roles.ts';

/** Una mesa sale de su grupo y queda libre; las demás siguen juntas. La que lleva la cuenta no puede salir. */
export const sacarDelGrupo = definirComando({
  nombre: 'mesa.sacar_del_grupo',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({ mesaId: id }),
  ejecutar: async (ctx: Contexto, { mesaId }): Promise<{ readonly mesaId: string }> => {
    const { tx, ambito } = ctx;
    const { mesas } = await apartarMesas(ctx, [mesaId]);
    const principal = principalDe(mesas, mesaId);
    const grupo = grupoDe(mesas, principal);
    const sale = grupo.find((mesa) => mesa.id === mesaId);
    if (sale === undefined || sale.id === principal.id) {
      throw new ErrorDominio(
        CODIGOS_ERROR.UNION_DE_MESAS_INVALIDA,
        grupo.length === 1
          ? 'Esa mesa ya no está unida a otra.'
          : `La mesa ${String(principal.numero)} lleva la cuenta: separa el grupo o saca a otra.`,
      );
    }
    const unionId = await repoSala.unionAbierta(tx, ambito.organizacionId, principal.id);
    if (grupo.length === 2) await repoSala.cerrarUnion(tx, principal.id, quien(ctx));
    else if (unionId !== null) await repoSala.sacarDeLaUnion(tx, unionId, sale.id);
    await repoSala.escribirMesa(
      tx,
      sale,
      { estado: 'libre', cuentaId: null, personas: 0, ocupadaDesde: null, atiendeId: null, unidaA: null },
      quien(ctx),
    );
    if (principal.cuentaId !== null) {
      await repoSala.anotarMovimiento(
        tx,
        {
          sucursalId: principal.sucursalId,
          tipo: 'separacion',
          cuentaId: principal.cuentaId,
          mesaOrigenId: principal.id,
          lineas: [{ mesa: sale.numero }],
        },
        quien(ctx),
      );
    }
    ctx.auditar({ entidadId: principal.id, payload: { principal: principal.numero, mesas: [sale.numero] } });
    return { mesaId: principal.id };
  },
});
