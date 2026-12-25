import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * La copia de un PIN que la dueña puede ver. Para entrar se usa su hash, y de un hash no se regresa al PIN; ésta sí, con una
 * clave que vive sólo en el servidor (`PIN_CIFRADO_CLAVE`). Tiene la misma forma que la del motor viejo: se leen entre sí.
 *
 * Va atada a su dueño: copiada a la fila de otra persona, o cambiada en una letra, no da un PIN.
 */
const VERSION = 'v1';
const ALGORITMO = 'aes-256-gcm';
const LARGO_DEL_VECTOR = 12;
const LARGO_DE_LA_ETIQUETA = 16;

const deQuien = (identidadId: string): Buffer => Buffer.from(`pin:${identidadId}`, 'utf8');

export function cifrarPin(pin: string, clave: Buffer, identidadId: string): string {
  const vector = randomBytes(LARGO_DEL_VECTOR);
  const cifra = createCipheriv(ALGORITMO, clave, vector).setAAD(deQuien(identidadId));
  const cuerpo = Buffer.concat([cifra.update(pin, 'utf8'), cifra.final()]);
  return [VERSION, ...[vector, cifra.getAuthTag(), cuerpo].map((parte) => parte.toString('base64url'))].join('.');
}

/** Nulo si no es de esta persona, se alteró, o se guardó con otra clave. */
export function descifrarPin(copia: string, clave: Buffer, identidadId: string): string | null {
  const [version, ...partes] = copia.split('.');
  const [vector, etiqueta, cuerpo] = partes.map((parte) => Buffer.from(parte, 'base64url'));
  if (version !== VERSION || vector === undefined || etiqueta === undefined || cuerpo === undefined) return null;
  try {
    const opciones = { authTagLength: LARGO_DE_LA_ETIQUETA };
    const abre = createDecipheriv(ALGORITMO, clave, vector, opciones).setAAD(deQuien(identidadId)).setAuthTag(etiqueta);
    return Buffer.concat([abre.update(cuerpo), abre.final()]).toString('utf8');
  } catch {
    // Así avisa que la etiqueta no cuadra. Para quien pregunta es lo mismo que no tenerla.
    return null;
  }
}
