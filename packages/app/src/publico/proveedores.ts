import type { Cobrador } from './cobrador.ts';

/** Lo que se contrata aparte. Mientras no haya con quién, no se manda nada, no se gasta nada y no se comprueba a nadie. */
export interface Proveedores {
  /**
   * Manda un mensaje corto a ese teléfono de México. Si el proveedor contesta que no lo mandó, lanza `NoSeMando`; cualquier
   * otro fallo, también tardarse, cuenta como mandado.
   */
  readonly mandar: ((mensaje: { readonly telefono: string; readonly texto: string; readonly senal: AbortSignal }) => Promise<void>) | null;
  /** ¿Es una persona? Cada reto sirve una vez. Lanza si no contestan. */
  readonly esPersona: ((reto: string, direccion: string, senal: AbortSignal) => Promise<boolean>) | null;
  /** Con quién se cobran los anticipos. Mientras no haya, a quien le tocaba pagar lo contesta el restaurante. */
  readonly cobrar: Cobrador | null;
}

/** El proveedor dijo claramente que ese mensaje no salió ni va a salir. */
export class NoSeMando extends Error {}

export const SIN_PROVEEDORES: Proveedores = { mandar: null, esPersona: null, cobrar: null };
