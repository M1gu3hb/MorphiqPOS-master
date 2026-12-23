/** La carta, como la ve quien toma la orden. Los precios, en centavos. */

export interface GrupoEnPantalla {
  readonly id: string;
  readonly nombre: string;
  /** `unica`: sólo una. `multiple`: varias. */
  readonly tipo: 'unica' | 'multiple';
  readonly obligatorio: boolean;
  readonly minimo: number | null;
  readonly maximo: number | null;
  readonly opciones: readonly {
    readonly id: string;
    readonly nombre: string;
    /** Lo que suma; negativo si resta. */
    readonly precioCentavos: number;
  }[];
}

export interface PlatilloEnPantalla {
  readonly id: string;
  readonly nombre: string;
  readonly descripcion: string | null;
  readonly precioCentavos: number;
  readonly agotado: boolean;
  readonly grupos: readonly GrupoEnPantalla[];
}

export interface CartaEnPantalla {
  readonly categorias: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly platillos: readonly PlatilloEnPantalla[];
  }[];
}
