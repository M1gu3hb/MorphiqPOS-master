import { createHmac } from 'node:crypto';

/**
 * El código que cambia cada 30 segundos en la tarjeta del cliente. Es TOTP (RFC 6238: SHA-1 y ocho cifras), el mismo que
 * hace sola la cartera de Google: su teléfono y el servidor sacan el mismo sin hablarse.
 *
 * El secreto de cada tarjeta no se guarda: sale de la llave del servidor y de su id. Con la base sola no se hace ninguno.
 */
const CADA = 30_000;
const CIFRAS = 8;
const BYTES_DEL_SECRETO = 20;
const TEXTO = new RegExp(`^MF1\\.([0-9A-Z]{26})\\.(\\d{${CIFRAS}}|A)$`);

export const pasoDe = (ahora: Date): number => Math.floor(ahora.getTime() / CADA);

export function secretoDe(secretoDeClientes: string, organizacionId: string, tarjetaId: string): Buffer {
  const llave = createHmac('sha256', secretoDeClientes).update('codigo-de-tarjeta').digest();
  return createHmac('sha256', llave).update(`${organizacionId}:${tarjetaId}`).digest().subarray(0, BYTES_DEL_SECRETO);
}

export function codigoDe(secreto: Buffer, paso: number): string {
  const cuenta = Buffer.alloc(8);
  cuenta.writeBigUInt64BE(BigInt(paso));
  const sello = createHmac('sha1', secreto).update(cuenta).digest();
  const numero = sello.readUInt32BE((sello.at(-1) ?? 0) & 15) & 0x7f_ff_ff_ff;
  return String(numero % 10 ** CIFRAS).padStart(CIFRAS, '0');
}

/** De qué momento es ese código. Se vale el de ahora y el de al lado, por los relojes corridos. */
export function pasoDelCodigo(secreto: Buffer, codigo: string, ahora: Date): number | null {
  const paso = pasoDe(ahora);
  return [paso, paso - 1, paso + 1].find((uno) => codigoDe(secreto, uno) === codigo) ?? null;
}

/** Lo que dice el código de una tarjeta. Sin `codigo`: el que no cambia. Nulo: no es de una tarjeta. */
export function entender(texto: string): { readonly llave: string; readonly codigo: string | null } | null {
  const [, llave, codigo] = TEXTO.exec(texto.trim().toUpperCase()) ?? [];
  if (llave === undefined || codigo === undefined) return null;
  return { llave, codigo: codigo === 'A' ? null : codigo };
}
