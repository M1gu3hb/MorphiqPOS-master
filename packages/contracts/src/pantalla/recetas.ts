import type { CantidadEscrita, InsumoCorto, UnidadBase } from './almacen.ts';

/** Una salsa, una masa, un caldo. No lleva existencia: al vender se gastan sus insumos. */
export interface PreparacionCorta {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: UnidadBase;
  /** Cuánto sale de una tanda. */
  readonly rinde: CantidadEscrita;
  readonly costoDeLaTandaCentavos: number | null;
  readonly version: number;
}

/** El empaque sólo se gasta si es para llevar. */
export type CuandoSeGasta = 'siempre' | 'aqui' | 'llevar';

export interface RenglonDeReceta {
  readonly id: string;
  readonly de:
    | { readonly tipo: 'insumo'; readonly insumo: InsumoCorto }
    | { readonly tipo: 'preparacion'; readonly preparacion: PreparacionCorta };
  /** Lo que llega al plato. */
  readonly cantidad: CantidadEscrita;
  /** Lo que se pierde al limpiar, en puntos base: 2000 es 20 %. De 1 kg quedan 800 g. */
  readonly mermaPb: number;
  /** Ya con la merma. Nulo: sin costo. */
  readonly costoCentavos: number | null;
  readonly cuando: CuandoSeGasta;
}

export interface RecetaEnPantalla {
  readonly de: {
    readonly tipo: 'platillo' | 'preparacion';
    readonly id: string;
    readonly nombre: string;
  };
  /** Un platillo: para cuántas porciones está escrita. Una preparación: cuánto sale, en su unidad. */
  readonly rinde: CantidadEscrita;
  readonly renglones: readonly RenglonDeReceta[];
  /**
   * De un platillo, una porción para comer aquí; de una preparación, la tanda. Nulo si a algo le falta costo:
   * no se suma a medias.
   */
  readonly costoCentavos: number | null;
  /** Los nombres de lo que no tiene costo. */
  readonly sinCosto: readonly string[];
  readonly precioCentavos: number | null;
  /** Lo que queda del precio, en puntos base. */
  readonly margenPb: number | null;
  /** El de los demás de su sección. */
  readonly margenDeSuSeccionPb: number | null;
  readonly alcanzaPara: number | null;
  readonly seAcabaPrimero: { readonly id: string; readonly nombre: string } | null;
  readonly version: number;
}

/** Los que se venden y no tienen receta, el más vendido primero. */
export interface RecetasPorEscribir {
  readonly platillos: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly vendidosEnTreintaDias: number;
  }[];
}

export interface PreparacionesEnPantalla {
  readonly preparaciones: readonly PreparacionCorta[];
}
