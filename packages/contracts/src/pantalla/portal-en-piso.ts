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
  /** Con la mesa abierta es la de la comanda, que ya lleva la alergia adelante. */
  readonly nota: string | null;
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
