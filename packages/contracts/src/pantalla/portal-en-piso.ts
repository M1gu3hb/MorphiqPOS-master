import type { OpcionesElegidas } from './cuenta.ts';

/** Lo del portal que ve quien atiende: quién pide desde su teléfono, y qué falta por confirmar. */

export interface ComensalEnPiso {
  readonly id: string;
  /** Por orden de llegada, desde 1: de aquí sale su color, el mismo que ve en su teléfono. */
  readonly numero: number;
  /** «Teléfono 4» si no puso el suyo. */
  readonly nombre: string;
  /** -1: ya no quedaban sillas. */
  readonly silla: number;
  /** La ven quien atiende y la cocina, nunca los otros teléfonos. */
  readonly alergia: string | null;
}

/** Dentro de cada renglón de `cuenta`: salió de un teléfono. */
export interface RenglonDelPortal {
  /** Con éste se manda. Es el mismo antes y después de abrir la mesa. */
  readonly renglonId: string;
  readonly ronda: string;
  /** Quién lo pidió. Dos iguales de dos personas no se juntan: la cuenta se divide con esto. */
  readonly de: string;
  /** Se agotó después de que lo pidieron: así no se puede mandar. */
  readonly agotado: boolean;
}

export interface PorConfirmar extends RenglonDelPortal {
  readonly nombre: string;
  readonly cantidad: number;
  readonly opciones: readonly OpcionesElegidas[];
  /** Si ya está en la comanda es la de ella, que lleva la alergia adelante; si no, la que escribió el comensal. */
  readonly nota: string | null;
  /**
   * Lo pidieron con la cuenta ya pedida: no está en ella ni cambia su total hasta que se manda. Sigue llamando aunque se
   * atienda la mesa; al cobrarla se quita.
   */
  readonly aparte: boolean;
}

/**
 * `sacar-telefonos`: nadie se queda en la mesa. Lo que ya está en la cuenta ahí sigue; lo que se juntaba o esperaba, no. Quien
 * esté ahí vuelve a leer el código. Cambiar el código de una mesa hace lo mismo.
 */
export interface TelefonosFuera {
  readonly mesaId: string;
  /** Cuántos salieron. Cero: no había nadie. */
  readonly salieron: number;
}

/** Dentro de cada mesa de `mesas`, en la principal de su grupo. */
export interface LlamadaDeMesa {
  /** `pedido`: hay algo por confirmar, llamen o no. Pedir la cuenta ya tiene su propio estado. */
  readonly motivo: 'mesero' | 'pedido';
  /** Desde cuándo esperan. */
  readonly desde: string;
  /** Lo último que hicieron. Es lo que se manda en `atender-mesa`: si entra algo después, sigue llamando. */
  readonly hasta: string;
  /** De quién es la mesa. Nulo si nadie la ha tomado. */
  readonly meseroId: string | null;
  /** Nadie ha abierto la mesa: para mandar hay que decir cuántos son. */
  readonly sinAbrir: boolean;
  readonly comensales: readonly ComensalEnPiso[];
  /** Lo que nadie ha visto ni mandado. */
  readonly renglones: readonly PorConfirmar[];
}
