import type { repoReservasPagos } from '@morphiqpos/data';

/**
 * Con quién se cobran los anticipos. La página y el libro nunca saben quién es: la tarjeta se escribe en la página del
 * proveedor, y aquí sólo se sabe si pagaron. Hoy no hay ninguno contratado.
 */

export interface CobroPorAbrir {
  /** La nuestra. Pedirlo otra vez con la misma no abre otro cobro. */
  readonly referencia: string;
  readonly centavos: number;
  readonly con: 'tarjeta' | 'transferencia';
  /** `garantia`: guarda la tarjeta sin cobrarla. */
  readonly tipo: 'anticipo' | 'garantia';
  readonly concepto: string;
  /** Lo arma el servidor: nunca lo que mande el navegador. */
  readonly regresaA: string;
  readonly vence: Date;
  readonly senal: AbortSignal;
}

export interface Cobrador {
  /** De quién son sus páginas. No se manda a nadie a otro lado. */
  readonly dominio: string;
  abre(cobro: CobroPorAbrir): Promise<{ readonly url: string; readonly suyo: string }>;
  /** Que ése ya no se pueda pagar. Repetirlo no hace nada. Lanza si no se pudo. */
  cierra(cobro: { readonly referencia: string; readonly suyo: string | null; readonly senal: AbortSignal }): Promise<void>;
  /**
   * Devuelve lo que entró, o cobra la garantía. Repetirlo con la misma referencia no lo mueve dos veces. `false`: el proveedor
   * dijo que no. Lanza si no contestó: entonces no se sabe, y se vuelve a pedir.
   */
  mueve(mover: {
    readonly que: 'devolver' | 'cobrar';
    readonly referencia: string;
    readonly suyo: string;
    readonly centavos: number;
    readonly senal: AbortSignal;
  }): Promise<boolean>;
  /** Revisa la firma sobre el cuerpo tal como llegó. Nulo: no es de ellos, o es de hace más de cinco minutos. */
  aviso(cuerpo: Uint8Array, cabeceras: { get(nombre: string): string | null }, ahora: Date): Promise<repoReservasPagos.AvisoGuardado | null>;
}
