import { repoLimite } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';

import { fallo } from '../errores.ts';
import { Rechazo } from '../fallos.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { huella } from '../saneado.ts';

/**
 * Teléfonos completos que puede buscar en un día, sin que sean de nadie, quien sólo ve las últimas cuatro cifras. Es una
 * sola cuenta por persona, la busque en Clientes o en las tarjetas.
 */
export const TELEFONOS_SIN_NADIE = { intentos: 60, ventanaSegundos: 24 * 60 * 60 } as const;

/** Busca con las diez cifras, y lo cuenta si no eran de nadie. A gerencia, que ya lo ve completo, no se le cuenta. */
export async function buscarTelefono<T>(
  { tx, ambito: { organizacionId, empleoId, rol } }: Contexto,
  buscar: () => Promise<readonly T[]>,
): Promise<readonly T[]> {
  if (esDeGerencia(rol)) return buscar();
  const clave = huella({ tope: 'cliente.telefono', organizacionId, empleoId });
  const rebasado = await repoLimite.contarIntentoEn(tx, [{ ...TELEFONOS_SIN_NADIE, clave }]);
  if (rebasado !== null) {
    throw new Rechazo('DEMASIADOS_INTENTOS', null, {
      ...fallo('DEMASIADOS_INTENTOS'),
      mensaje: 'Van muchos teléfonos que no están. Búscalo por su nombre o por los últimos cuatro números.',
      datos: { esperaSegundos: rebasado.esperaSegundos },
    });
  }
  const hallados = await buscar();
  if (hallados.length > 0) await repoLimite.devolverIntento(tx, [clave]);
  return hallados;
}
