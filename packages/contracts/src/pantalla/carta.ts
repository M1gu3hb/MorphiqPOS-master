import type { ComoSeVende, Medida } from './carta-para-editar.ts';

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
  /** La dirección de su foto. */
  readonly foto: string | null;
  /** Por peso, el de un kilo o un litro. Con medidas, el de la primera. */
  readonly precioCentavos: number;
  readonly vende: ComoSeVende;
  /** La primera es la de siempre: la que va si no se dice otra. Vacío: tiene un solo precio. */
  readonly medidas: readonly Medida[];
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
