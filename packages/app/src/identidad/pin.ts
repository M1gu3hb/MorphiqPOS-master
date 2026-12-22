import { createHmac } from 'node:crypto';

import { hash, verify } from '@node-rs/argon2';

/**
 * Guardar, comparar y encontrar un PIN.
 *
 * Son diez mil combinaciones: lo que lo protege no es el PIN, son los límites (`limites.ts`), el costo de
 * Argon2id y la pimienta, que vive sólo en el servidor. Con la base robada y sin pimienta no hay nada que
 * probar.
 */

/** Lo recomendado por OWASP para Argon2id. El 2 es Argon2id: la librería lo da como un enum constante. */
const COSTO = { algorithm: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const FORMA_PIN = /^[0-9]{4,8}$/;

function conPimienta(pin: string, pimienta: string): string {
  return createHmac('sha256', pimienta).update(pin, 'utf8').digest('hex');
}

export async function hashearPin(pin: string, pimienta: string): Promise<string> {
  return hash(conPimienta(pin, pimienta), COSTO);
}

export async function verificarPin(
  pin: string,
  guardado: string,
  pimienta: string,
): Promise<boolean> {
  try {
    return await verify(guardado, conPimienta(pin, pimienta), COSTO);
  } catch {
    // Un hash dañado no abre: contesta igual que un PIN malo.
    return false;
  }
}

/** Con esto se busca de quién es un PIN en ese negocio. El prefijo la separa de las otras cuentas. */
export function huellaDelPin(pin: string, organizacionId: string, pimienta: string): string {
  return createHmac('sha256', pimienta)
    .update(`pin-de-negocio:${organizacionId}:${pin}`, 'utf8')
    .digest('hex');
}
