import type { CantidadEscrita, OperacionHecha } from './almacen.ts';

/** La carta como la edita gerencia, y la ficha de un platillo. Los precios, en centavos. */

/** Cómo se enseña la carta. Un negocio nuevo empieza en `sin`. */
export const FOTOS_DE_LA_CARTA = ['sin', 'foto', 'mancha'] as const;
export type FotosDeLaCarta = (typeof FOTOS_DE_LA_CARTA)[number];

export const MARCAS_DE_PLATILLO = ['popular', 'picante', 'vegetariano', 'nuevo'] as const;
export type MarcaDePlatillo = (typeof MARCAS_DE_PLATILLO)[number];

/** Los dos en falso: está guardado, pero no se vende. */
export interface DondeSeVe {
  readonly puntoDeVenta: boolean;
  readonly portal: boolean;
}

export interface PlatilloEnCarta {
  readonly id: string;
  readonly nombre: string;
  readonly precioCentavos: number;
  readonly agotado: boolean;
  readonly seVe: DondeSeVe;
  /** Nulo: le falta receta, o a un insumo de su receta le falta costo. */
  readonly costoCentavos: number | null;
  readonly falta: 'receta' | 'costo' | null;
  /** Para cuántos alcanza con lo que hay. Nulo: sin receta, o ninguno de sus insumos lleva cuenta. */
  readonly alcanzaPara: number | null;
}

export interface OpcionDeGrupo {
  readonly id: string;
  readonly nombre: string;
  /** Lo que suma; negativo si resta. */
  readonly precioCentavos: number;
  readonly agotada: boolean;
  /** Lo que gasta de más o, negativo, lo que deja de gastar. */
  readonly gasta: readonly { readonly insumoId: string; readonly cantidad: CantidadEscrita }[];
}

/** Un grupo se escribe una vez y se pone en los platillos que lo usan. */
export interface GrupoDeBiblioteca {
  readonly id: string;
  readonly nombre: string;
  readonly minimo: number;
  /** Nulo: las que quiera. */
  readonly maximo: number | null;
  readonly opciones: readonly OpcionDeGrupo[];
  readonly loUsan: readonly { readonly id: string; readonly nombre: string }[];
  readonly version: number;
}

export interface CartaParaEditar {
  readonly fotos: FotosDeLaCarta;
  readonly secciones: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly estacionId: string;
    readonly platillos: readonly PlatilloEnCarta[];
  }[];
  readonly grupos: readonly GrupoDeBiblioteca[];
  readonly estaciones: readonly { readonly id: string; readonly nombre: string }[];
  readonly archivados: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly seccion: string;
    readonly precioCentavos: number;
  }[];
}

/** Chico, grande, copa. La primera es la de siempre: su precio es el del platillo. */
export interface Medida {
  readonly id: string;
  readonly nombre: string;
  readonly precioCentavos: number;
  /** 10000 es la receta completa; 15000, vez y media. */
  readonly recetaPb: number;
}

export type ComoSeVende =
  | { readonly tipo: 'pieza' }
  /** El precio y la receta son de un kilo o de un litro. Las cantidades, en gramos o mililitros. */
  | {
      readonly tipo: 'peso';
      readonly unidad: 'g' | 'ml';
      readonly minimo: CantidadEscrita;
      readonly sugeridas: readonly CantidadEscrita[];
    };

export interface FichaDePlatillo extends PlatilloEnCarta {
  readonly descripcion: string | null;
  readonly seccionId: string;
  /** Nulo: la de su parte de la carta. */
  readonly estacionId: string | null;
  readonly vende: ComoSeVende;
  /** Vacío: tiene un solo precio. */
  readonly medidas: readonly Medida[];
  /** En el orden en que se preguntan. */
  readonly grupoIds: readonly string[];
  readonly marcas: readonly MarcaDePlatillo[];
  readonly vendidosEnTreintaDias: number;
  readonly precioAnterior: { readonly centavos: number; /** Cuándo dejó de costar eso, en ISO. */ readonly hasta: string } | null;
  readonly version: number;
}

export interface PreciosCambiados {
  /** Los de la vista previa regresan con lo que se vio: su `version` y su `antesCentavos`. */
  readonly precios: readonly {
    readonly id: string;
    readonly version: number;
    readonly antesCentavos: number;
    readonly ahoraCentavos: number;
  }[];
  /** Nulo si sólo fue vista previa. */
  readonly hecho: OperacionHecha | null;
}

/** Lo que se agotó, y los platillos que con eso ya no se pueden pedir: su grupo obligatorio se quedó sin opciones. */
export interface Agotado {
  readonly id: string;
  readonly agotado: boolean;
  readonly tambien: readonly { readonly id: string; readonly nombre: string }[];
}
