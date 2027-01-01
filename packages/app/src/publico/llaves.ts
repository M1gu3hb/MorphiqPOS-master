import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Una llave distinta para cada cosa, todas del mismo secreto. Ninguna es la de los PIN ni la de las sesiones. */
const llaveDe = (secreto: string, para: string): Buffer => createHmac('sha256', secreto).update(`publico:${para}`).digest();

export type ParaQue = 'telefono' | 'codigo' | 'aparato' | 'intento' | 'tope' | 'ticket' | 'enlace' | 'reserva';

/**
 * La huella de algo que no se guarda tal cual. Lleva el negocio adentro: con la base en la mano no se sigue a la misma
 * persona de un restaurante a otro. Con un hash solo, los teléfonos se adivinarían todos.
 */
export const huellaDe = (secreto: string, para: ParaQue, organizacionId: string, valor: string): string =>
  createHmac('sha256', llaveDe(secreto, para)).update(`${organizacionId}:${valor}`).digest('hex');

/** En tiempo parejo: tardar menos con las primeras letras malas las iría diciendo. */
export function esLaMisma(una: string, otra: string): boolean {
  const [a, b] = [Buffer.from(una), Buffer.from(otra)];
  return a.length === b.length && timingSafeEqual(a, b);
}

export const alAzar = (bytes: number): string => randomBytes(bytes).toString('base64url');

/** `__Host-`: el navegador no deja que otra página de otro dominio la ponga ni la cambie. Una por negocio. */
const cookieDe = (que: string, organizacionId: string): string =>
  `__Host-${que}-${createHash('sha256').update(organizacionId).digest('hex').slice(0, 8)}`;
export const cookieDelTelefono = (organizacionId: string): string => cookieDe('tel', organizacionId);
/** Sólo cuenta cuántas veces ha apartado ese aparato. */
export const cookieDeQuienReserva = (organizacionId: string): string => cookieDe('rl', organizacionId);
