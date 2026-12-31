import type { Transaccion } from '@morphiqpos/data';
import { limpiarTelefono, sirveTelefono } from '@morphiqpos/domain/publico';

import { escribirCookie, leerCookie } from '../http/cookies.ts';
import { Negado, type ContextoPublico } from '../publico/accion.ts';
import { alAzar, cookieDeQuienReserva, huellaDe } from '../publico/llaves.ts';
import type { Proveedores } from '../publico/proveedores.ts';
import { exigirTelefono } from '../publico/telefono.ts';

/**
 * Quién aparta. Con quién mandar el código, es el teléfono que comprobó ese aparato. Mientras no lo haya, el que escribió: sirve para
 * que el restaurante le llame, y para nada más. Con él no se abre ninguna reserva ni se enseña lo que ya tenga.
 */

/** Para comprobar un teléfono hace falta con quién mandarle el código y con quién ver que lo pide una persona. */
export const seComprueba = ({ mandar, esPersona }: Proveedores): boolean => mandar !== null && esPersona !== null;

/** La persona de un teléfono comprobado. */
export const personaDe = (ctx: Pick<ContextoPublico, 'secreto' | 'negocio'>, telefono: string): string =>
  huellaDe(ctx.secreto, 'telefono', ctx.negocio.organizacionId, telefono);

export interface QuienAparta {
  readonly telefono: string;
  /** Uno escrito nunca es la misma persona que uno comprobado, aunque sea el mismo número. */
  readonly persona: string;
  readonly comprobado: boolean;
}

export async function quienAparta(tx: Transaccion, ctx: ContextoPublico, escrito: string | undefined): Promise<QuienAparta> {
  if (seComprueba(ctx.proveedores)) {
    const { telefono } = await exigirTelefono(tx, ctx);
    return { telefono, persona: personaDe(ctx, telefono), comprobado: true };
  }
  const telefono = limpiarTelefono(escrito ?? '');
  if (!sirveTelefono(telefono)) throw new Negado('telefono');
  return { telefono, persona: personaDe(ctx, `escrito:${telefono}`), comprobado: false };
}

const MEDIO_ANO = 180 * 24 * 3_600;

/** El aparato, sólo para contar cuántas ha apartado. No dice de quién es ni abre nada. */
export function suAparato({ secreto, negocio: { organizacionId }, cookies }: ContextoPublico): {
  readonly huella: string;
  readonly cookies: readonly string[];
} {
  const cookie = cookieDeQuienReserva(organizacionId);
  const trae = leerCookie(cookies, cookie);
  const sirve = trae !== undefined && /^[\w-]{43}$/.test(trae);
  const llave = sirve ? trae : alAzar(32);
  return {
    huella: huellaDe(secreto, 'aparato', organizacionId, `reservas:${llave}`),
    cookies: sirve ? [] : [escribirCookie(cookie, llave, { maxEdadSegundos: MEDIO_ANO, segura: true })],
  };
}
