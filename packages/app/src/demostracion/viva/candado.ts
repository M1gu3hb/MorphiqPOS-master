import type { RitmoDeDemostracion } from '@morphiqpos/contracts';
import { CODIGOS_ERROR, ErrorDominio, RITMOS_DE_DEMOSTRACION } from '@morphiqpos/contracts';
import { repoDemostracion } from '@morphiqpos/data';

import { Rechazo } from '../../fallos.ts';
import type { Contexto } from '../../mesas/apartar.ts';

/**
 * El candado de todo el modo automático: sólo en un negocio marcado a mano en la base. Se lee dentro de la transacción de
 * cada acción, y en cualquier otro negocio contesta que no y queda anotado quién lo pidió.
 */
export async function exigirDemostracion(ctx: Contexto): Promise<repoDemostracion.Marca> {
  const marca = await repoDemostracion.leerMarca(ctx.tx, ctx.ambito.organizacionId);
  if (marca === null) throw new Rechazo('SIN_PERMISO', 'denegado');
  return marca;
}

/** Sólo el que se mueve solo tiene marcha: en su pareja, nada escribe por su cuenta. */
export async function exigirViva(ctx: Contexto): Promise<void> {
  const { esViva } = await exigirDemostracion(ctx);
  if (!esViva) throw new Rechazo('SIN_PERMISO', 'denegado');
}

/** Lo mismo para lo que escribe en la pareja o borra: la marca sigue puesta hasta que esto acabe. */
export async function apartarLaPareja({ tx, ambito }: Contexto): Promise<repoDemostracion.Marca> {
  const marca = await repoDemostracion.apartarPareja(tx, ambito.organizacionId);
  if (marca === null) throw new Rechazo('SIN_PERMISO', 'denegado');
  return marca;
}

/**
 * Si alguien anotó desde cuándo vende de verdad, aunque siga marcado ya nada de esto le mete ventas ni le pone encima lo de su
 * pareja. Con todo lo demás se sigue trabajando.
 */
export const yaVendeDeVerdad = (): ErrorDominio =>
  new ErrorDominio(CODIGOS_ERROR.MANTENIMIENTO_NO_CONFIRMADO, 'Este negocio ya vende de verdad. El modo automático ya no se usa aquí.');

export const ritmoDe = (guardado: string): RitmoDeDemostracion =>
  RITMOS_DE_DEMOSTRACION.find((uno) => uno === guardado) ?? 'demo';
