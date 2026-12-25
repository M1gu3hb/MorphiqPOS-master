/** Las estaciones de cocina: qué prepara cada una, y desde cuándo hay que apurarse. */

export interface EstacionDeCocina {
  readonly id: string;
  readonly nombre: string;
  /** `#rrggbb`. */
  readonly color: string;
  /** Recibe lo que nadie más prepara. Siempre hay una y sólo una: no se quita. */
  readonly general: boolean;
  readonly orden: number;
  /** Comandas que tiene sin salir: para avisarlo si se quita a medio servicio. */
  readonly enCurso: number;
  /** Ya se quitó y todavía tiene algo en el fuego. Sólo sale en la pantalla de cocina. */
  readonly quitada?: true;
}

/** Desde qué minuto hay que apurar una comanda, y desde cuál va atrasada. */
export interface MinutosDeCocina {
  readonly apurar: number;
  readonly atrasada: number;
}

export interface AjustesDeCocina {
  readonly estaciones: readonly EstacionDeCocina[];
  /** Toda la carta, en su orden. */
  readonly categorias: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly platillos: number;
    /** La que lo prepara de verdad: sin elegir, la general. */
    readonly estacionId: string;
    /** Los que van a otra porque así se eligió en su ficha. */
    readonly aparte: readonly { readonly estacionId: string; readonly platillos: number }[];
  }[];
  readonly minutos: MinutosDeCocina;
  /** Quien elige una estación en Cocina la ve en papeles, con su pase. Apagado, ve sus tarjetas. */
  readonly porEstacion: boolean;
  /** Lo que tarda en salir una comanda: la mediana de los últimos 7 días. Nulo si han sido muy pocas. */
  readonly salenEnMinutos: number | null;
  /** Quién lo cambió por última vez. */
  readonly cambio: { readonly quien: string; readonly cuando: string } | null;
  readonly version: number;
}

/** Cuántas caben, sin contar las que se quitaron. */
export const TOPE_DE_ESTACIONES = 6;
