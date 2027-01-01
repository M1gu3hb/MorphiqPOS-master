import { randomBytes } from 'node:crypto';

/** 130 bits al azar, con letras que no se confunden: 32 no reparte de más ninguna. */
const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** La llave de una tarjeta nueva: no se adivina ni sale de quién es. */
export const nuevaLlave = (): string => Array.from(randomBytes(26), (byte) => LETRAS[byte & 31]).join('');
