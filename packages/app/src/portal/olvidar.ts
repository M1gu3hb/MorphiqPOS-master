import { repoAjustes, repoPortal, type Transaccion } from '@morphiqpos/data';
import { valeDesde } from '@morphiqpos/domain/portal';

import { portalGuardado } from './ajustes-guardados.ts';

const DIA_MS = 24 * 60 * 60_000;

/**
 * Lo de los clientes que ya se fueron. La alergia dura lo que su visita; su nombre, su comentario y sus notas, los días que diga
 * el negocio. Se llama cada vez que entra alguien del equipo: también con el portal apagado, lo guardado se acaba.
 */
export async function olvidarAQuienSeFue(tx: Transaccion, organizacionId: string, ahora: Date): Promise<void> {
  const { guardaDias } = portalGuardado(await repoAjustes.verValores(tx, organizacionId));
  const guarda = new Date(ahora.getTime() - guardaDias * DIA_MS);
  await repoPortal.olvidarLoViejo(tx, organizacionId, valeDesde(ahora), guarda);
}
