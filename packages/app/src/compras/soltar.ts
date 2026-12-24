import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoPapeles, type repoOperaciones } from '@morphiqpos/data';

import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';

/**
 * Aparta la nota de una compra o de un gasto que se va a deshacer. Si después se le abonó, no se puede: ese
 * dinero se quedaría pagando algo que ya no existe.
 */
export async function soltarPapel({ tx, ambito }: Contexto, { id }: repoOperaciones.Operacion): Promise<void> {
  const papelId = await repoPapeles.papelDe(tx, ambito.organizacionId, id);
  if (papelId === null) return;
  await repoPapeles.apartarPapeles(tx, ambito.organizacionId, sucursalDe(ambito), [papelId]);
  if (await repoPapeles.tieneAbonos(tx, papelId, id)) {
    throw new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, 'Ya se le abonó. Primero deshaz ese pago.');
  }
}
