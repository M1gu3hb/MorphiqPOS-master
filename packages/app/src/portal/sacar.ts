import type { TelefonosFuera } from '@morphiqpos/contracts';
import { repoPortal } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarMesas, grupoDe, principalDe, type Apartado, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';

/** Deja sin teléfonos la mesa y las que tenga unidas, ya apartadas. Devuelve cuántos salieron. */
export async function sacarDeLaMesa(
  { tx, ambito, ahora }: Contexto,
  { mesas }: Pick<Apartado, 'mesas'>,
  mesaId: string,
): Promise<number> {
  const principal = principalDe(mesas, mesaId);
  const { cuentaId } = principal;
  const visitas = await repoPortal.apartarVisitasDe(
    tx,
    ambito.organizacionId,
    cuentaId === null
      ? { cuentas: [], mesas: grupoDe(mesas, principal).map((mesa) => mesa.id) }
      : { cuentas: [cuentaId], mesas: [] },
  );
  let salieron = 0;
  for (const visita of visitas) {
    salieron += await repoPortal.sacarATodos(tx, visita.id, ahora);
    if (visita.cuentaId !== null) continue;
    await repoPortal.escribirVisita(tx, visita.id, { cerrada_en: ahora });
    await repoPortal.olvidar(tx, [visita.id]);
  }
  return salieron;
}

/**
 * Saca de una mesa a todos los teléfonos. Lo que ya está en la cuenta ahí se queda; lo que se juntaba o esperaba, no. Quien de
 * verdad esté ahí vuelve a leer el código. Repetirlo no hace nada.
 */
export const sacarTelefonos = definirComando({
  nombre: 'portal.sacar_telefonos',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({ mesaId: id }),
  ejecutar: async (ctx: Contexto, { mesaId }): Promise<TelefonosFuera> => {
    const apartado = await apartarMesas(ctx, [mesaId]);
    const principal = principalDe(apartado.mesas, mesaId);
    const salieron = await sacarDeLaMesa(ctx, apartado, mesaId);
    ctx.auditar({ entidadId: principal.id, payload: { cuentaId: principal.cuentaId, salieron } });
    return { mesaId: principal.id, salieron };
  },
});
