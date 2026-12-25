import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoSala } from '@morphiqpos/data';
import { atiendeElPiso } from '@morphiqpos/domain';

import type { Contexto } from './apartar.ts';

/** Que esa persona siga trabajando aquí y atienda el piso: a su nombre queda una mesa. */
export async function exigirQueAtienda(
  { tx, ambito }: Contexto,
  meseroId: string,
  sucursalId: string,
): Promise<void> {
  const entra = await repoSala.empleoActivo(tx, ambito.organizacionId, meseroId);
  const esDeAqui = entra?.sucursalId === null || entra?.sucursalId === sucursalId;
  if (entra === null || !esDeAqui || !atiendeElPiso(entra.rol)) {
    throw new ErrorDominio(
      CODIGOS_ERROR.ACCESO_NO_ENCONTRADO,
      'Esa persona no puede atender mesas aquí.',
    );
  }
}
