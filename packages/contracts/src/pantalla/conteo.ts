import type { CantidadEscrita, OperacionHecha, Presentacion, QuienLoHizo, UnidadBase } from './almacen.ts';

/** Contar, y anotar lo que se echó a perder, lo que se consumió y lo que llegó sin nota. */

export interface InsumoPorContar {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: UnidadBase;
  readonly presentaciones: readonly Presentacion[];
  readonly contado: { readonly en: string; readonly quien: QuienLoHizo } | null;
}

/** No trae cuánto debería haber: eso se dice después de escribir, y sólo a gerencia. */
export interface PorContar {
  /** Los que más conviene contar hoy: los que quedaron en negativo, los que más dinero mueven y los que más fallan. */
  readonly hoy: readonly InsumoPorContar[];
  /** Todos, en el orden del estante. */
  readonly lugares: readonly {
    readonly id: string | null;
    readonly nombre: string;
    readonly insumos: readonly InsumoPorContar[];
  }[];
}

export interface Contado extends OperacionHecha {
  readonly insumoId: string;
  readonly conto: CantidadEscrita;
  /** El primero de ese insumo aquí: es lo que había, y no falta ni sobra nada. */
  readonly primero: boolean;
  /** Lo que decía haber en ese momento. Nulo: es el primero, o quien contó no es gerencia. Lo mismo las que siguen. */
  readonly debia: CantidadEscrita | null;
  readonly diferencia: CantidadEscrita | null;
  readonly diferenciaCentavos: number | null;
  /** Se sale de lo normal para ese insumo: conviene contarlo otra vez. */
  readonly raro: boolean;
  /** Otra persona lo contó en la última media hora y puso otra cosa. */
  readonly choca: {
    readonly quien: QuienLoHizo;
    readonly conto: CantidadEscrita;
    readonly en: string;
  } | null;
}

export interface ResumenDelConteo {
  readonly contados: number;
  readonly deCuantos: number;
  readonly faltaCentavos: number;
  readonly sobraCentavos: number;
  readonly peores: readonly {
    readonly insumoId: string;
    readonly nombre: string;
    readonly diferencia: CantidadEscrita;
    readonly centavos: number | null;
  }[];
}

/** Los más usados, primero. */
export interface MotivosDeMerma {
  readonly motivos: readonly {
    readonly id: string;
    readonly nombre: string;
    /** Cuántas veces se usó este mes en esta sucursal. Sólo con `con: 'veces'`, a quien lleva el almacén. */
    readonly veces?: number;
  }[];
}

export interface AlmacenMovido extends OperacionHecha {
  /** Lo que costó. Nulo: a algo le falta costo, o quien lo anotó no ve costos. */
  readonly valorCentavos: number | null;
  /** Vacío para quien no ve el inventario. */
  readonly quedo: readonly {
    readonly insumoId: string;
    readonly nombre: string;
    readonly existencia: CantidadEscrita;
  }[];
}
