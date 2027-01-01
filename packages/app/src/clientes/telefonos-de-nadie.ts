import { CODIGOS_ERROR, esErrorDominio } from '@morphiqpos/contracts';
import { repoLimite } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';

import { fallo } from '../errores.ts';
import { Rechazo, RechazoQueCuenta } from '../fallos.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { huella } from '../saneado.ts';

/**
 * Teléfonos completos que puede probar en un día quien sólo ve las últimas cuatro cifras: los que busca y no son de nadie, y
 * los que da de alta y ya son de alguien. Es una sola cuenta por persona, en Clientes, en las tarjetas o en una cuenta.
 */
export const TELEFONOS_SIN_NADIE = { intentos: 60, ventanaSegundos: 24 * 60 * 60 } as const;

/** Cuenta uno, o se detiene si ya van muchos. Nulo a gerencia, que ya lo ve completo: no se le cuenta. */
async function contarUno({ tx, ambito }: Contexto, mensaje: string): Promise<repoLimite.Tope | null> {
  const { organizacionId, empleoId, rol } = ambito;
  if (esDeGerencia(rol)) return null;
  const tope = { ...TELEFONOS_SIN_NADIE, clave: huella({ tope: 'cliente.telefono', organizacionId, empleoId }) };
  const rebasado = await repoLimite.contarIntentoEn(tx, [tope]);
  if (rebasado === null) return tope;
  const datos = { esperaSegundos: rebasado.esperaSegundos };
  throw new Rechazo('DEMASIADOS_INTENTOS', null, { ...fallo('DEMASIADOS_INTENTOS'), mensaje, datos });
}

/** Busca con las diez cifras, y lo cuenta si no eran de nadie. */
export async function buscarTelefono<T>(ctx: Contexto, buscar: () => Promise<readonly T[]>): Promise<readonly T[]> {
  const tope = await contarUno(ctx, 'Van muchos teléfonos que no están. Búscalo por su nombre o por los últimos cuatro números.');
  const hallados = await buscar();
  if (tope !== null && hallados.length > 0) await repoLimite.devolverIntento(ctx.tx, [tope.clave]);
  return hallados;
}

/** Da de alta a alguien con su teléfono, y lo cuenta si ya era de otro: ese rechazo dice que es cliente. */
export async function altaConTelefono<T>(ctx: Contexto, alta: () => Promise<T>): Promise<T> {
  const tope = await contarUno(ctx, 'Van muchos teléfonos hoy. Búscalo por su nombre, o que gerencia lo dé de alta.');
  if (tope === null) return alta();
  try {
    const hecha = await alta();
    await repoLimite.devolverIntento(ctx.tx, [tope.clave]);
    return hecha;
  } catch (error) {
    if (!esErrorDominio(error) || error.codigo !== CODIGOS_ERROR.CLIENTE_YA_ESTA) throw error;
    throw new RechazoQueCuenta(error, async () => void (await repoLimite.contarIntento([tope])));
  }
}
