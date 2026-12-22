import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

/**
 * Lo que baja una cuenta, mueve el cajón o aparta una mesa lleva su porqué: es lo que la dueña lee
 * después. Devuelve el motivo limpio.
 */
export function exigirMotivo(motivo: string, mensaje: string, letras = 3): string {
  const limpio = motivo.trim();
  if (limpio.length >= letras) return limpio;
  throw new ErrorDominio(CODIGOS_ERROR.MOTIVO_OBLIGATORIO, mensaje, { letras });
}
