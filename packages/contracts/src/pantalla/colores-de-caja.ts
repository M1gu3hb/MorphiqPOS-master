/**
 * Los colores que se le pueden poner a una caja. La pantalla habla de colores y la base guarda su nombre:
 * así un tono se puede ajustar sin tocar lo guardado. Se traduce al entrar y al salir del motor.
 */
export const COLORES_DE_CAJA = {
  verde: '#2f7d74',
  naranja: '#f2743a',
  amarillo: '#f0b23c',
  azul: '#4a6cf0',
  rosa: '#cf4f7d',
  morado: '#7d5bd8',
  celeste: '#3f9fd6',
  olivo: '#7b8a3c',
} as const;

const PARES = Object.entries(COLORES_DE_CAJA);

/** De la pantalla a la base. Nulo si no es uno de la lista. */
export function nombreDelColor(color: string): string | null {
  return PARES.find(([, uno]) => uno === color.toLowerCase())?.[0] ?? null;
}

/** De la base a la pantalla. Nulo si no tiene o no se conoce: entonces sale de su lugar. */
export function colorDeCaja(nombre: string | null): string | null {
  return PARES.find(([uno]) => uno === nombre)?.[1] ?? null;
}
