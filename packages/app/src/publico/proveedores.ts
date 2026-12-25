/** Lo que se contrata aparte. Mientras no haya con quién, no se manda nada, no se gasta nada y no se comprueba a nadie. */
export interface Proveedores {
  /** Manda un mensaje corto a ese teléfono de México. Lanza si no salió. */
  readonly mandar: ((mensaje: { readonly telefono: string; readonly texto: string; readonly senal: AbortSignal }) => Promise<void>) | null;
  /** ¿Es una persona? Cada reto sirve una vez. Lanza si no contestan. */
  readonly esPersona: ((reto: string, direccion: string, senal: AbortSignal) => Promise<boolean>) | null;
}

export const SIN_PROVEEDORES: Proveedores = { mandar: null, esPersona: null };
