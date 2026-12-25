import { randomBytes } from 'node:crypto';

import { esLaMisma, huellaDe } from '../publico/llaves.ts';

/**
 * Lo que abre una reserva: qué reserva es y qué vuelta lleva, firmado. No se guarda: se vuelve a hacer. La firma se revisa
 * antes de ir a la base, y al subir su vuelta el enlace que alguien reenvió deja de servir.
 */

const firmaDe = (secreto: string, organizacionId: string, id: string, vuelta: number) =>
  Buffer.from(huellaDe(secreto, 'reserva', organizacionId, `${id}:${String(vuelta)}`), 'hex').toString('base64url');

export interface DeQueReserva {
  readonly id: string;
  readonly vuelta: number;
}

export const llaveDe = (secreto: string, organizacionId: string, { id, vuelta }: DeQueReserva): string =>
  `${id.replaceAll('-', '')}.${String(vuelta)}.${firmaDe(secreto, organizacionId, id, vuelta)}`;

const FORMA = /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})\.(\d{1,4})\.([\w-]{43})$/;

/** Nulo: no la hicimos aquí. */
export function reservaDeLaLlave(secreto: string, organizacionId: string, llave: string): DeQueReserva | null {
  const partes = FORMA.exec(llave);
  if (partes === null) return null;
  const id = partes.slice(1, 6).join('-');
  const vuelta = Number(partes[6]);
  return esLaMisma(partes[7] ?? '', firmaDe(secreto, organizacionId, id, vuelta)) ? { id, vuelta } : null;
}

/** Sin las que se confunden al decirlas: 0 y O, 1, I y L. */
const DEL_FOLIO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function folioNuevo(): string {
  const parejas = 256 - (256 % DEL_FOLIO.length);
  const letras = [...randomBytes(32)].filter((byte) => byte < parejas).slice(0, 7);
  return letras.length === 7 ? letras.map((byte) => DEL_FOLIO[byte % DEL_FOLIO.length]).join('') : folioNuevo();
}
