/**
 * Lo que guarda la auditoría, leído con cuidado: es de muchos comandos, y también del motor viejo, que usó los
 * mismos nombres con otra forma. Lo que no viene o no tiene la forma esperada es nulo: nunca truena ni sale crudo.
 */

export type Payload = Readonly<Record<string, unknown>>;

const esObjeto = (valor: unknown): valor is Payload =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);

/** Lo que hay en `a.b.c`, o `undefined`. */
export function campo(payload: unknown, camino: string): unknown {
  return camino
    .split('.')
    .reduce<unknown>((dentro, clave) => (esObjeto(dentro) ? dentro[clave] : undefined), payload);
}

/** Un texto corto que alguien escribió. */
const LARGO_DE_UN_TEXTO = 200;
export function texto(payload: unknown, camino: string): string | null {
  const valor = campo(payload, camino);
  const limpio = typeof valor === 'string' ? valor.trim().slice(0, LARGO_DE_UN_TEXTO) : '';
  return limpio === '' ? null : limpio;
}

/** Centavos: se guardan como texto, porque JSON no sabe escribir un `bigint`, o como número. */
export function dinero(payload: unknown, camino: string): bigint | null {
  const valor = campo(payload, camino);
  if (typeof valor === 'number') return Number.isSafeInteger(valor) ? BigInt(valor) : null;
  return typeof valor === 'string' && /^-?\d{1,15}$/.test(valor) ? BigInt(valor) : null;
}

export function numero(payload: unknown, camino: string): number | null {
  const valor = campo(payload, camino);
  if (typeof valor !== 'number' && typeof valor !== 'string') return null;
  return valor !== '' && Number.isFinite(Number(valor)) ? Number(valor) : null;
}

export const esCierto = (payload: unknown, camino: string): boolean => campo(payload, camino) === true;

export function lista(payload: unknown, camino: string): readonly unknown[] {
  const valor = campo(payload, camino);
  return Array.isArray(valor) ? valor : [];
}

export const numeros = (payload: unknown, camino: string): readonly number[] =>
  lista(payload, camino).filter((uno): uno is number => typeof uno === 'number');

export const ids = (payload: unknown, camino: string): readonly string[] =>
  lista(payload, camino).filter(esId);

const FORMA_DE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esId = (valor: unknown): valor is string => typeof valor === 'string' && FORMA_DE_ID.test(valor);
export function unId(payload: unknown, camino: string): string | null {
  const valor = campo(payload, camino);
  return esId(valor) ? valor : null;
}

export const sumaDe = (importes: readonly (bigint | null)[]): bigint =>
  importes.reduce<bigint>((suma, uno) => suma + (uno ?? 0n), 0n);
