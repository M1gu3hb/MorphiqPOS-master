import { repoPortal, repoRenglones } from '@morphiqpos/data';

import type { EnServicio } from '../mesas/apartar.ts';

/** Quien pidió desde su teléfono se entera de que el mesero cambió o quitó algo de lo suyo. Va al final: aparta su visita. */
export async function decirQueCambio(
  { tx, ambito, ahora }: EnServicio,
  cuentaId: string,
  tocados: readonly repoRenglones.Renglon[],
): Promise<void> {
  if (tocados.every(({ portalId }) => portalId === null)) return;
  const { organizacionId } = ambito;
  const [visita] = await repoPortal.apartarVisitasDe(tx, organizacionId, {
    cuentas: [cuentaId],
    mesas: [],
  });
  if (visita === undefined) return;
  const quedan = (await repoRenglones.leerRenglones(tx, organizacionId, cuentaId)).some(
    ({ anulada, portalId }) => !anulada && portalId !== null,
  );
  await repoPortal.decirle(tx, visita.id, quedan ? 'cambio' : 'vacio', ahora);
}
