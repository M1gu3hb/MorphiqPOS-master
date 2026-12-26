import type { CantidadEscrita } from './almacen.ts';

/** Lo que ve quien lleva el negocio: qué atender hoy y cómo fue un periodo. */

export interface PorAtender {
  /** Lo que se acaba a más tardar mañana, lo más urgente primero. */
  readonly insumos: readonly {
    readonly insumoId: string;
    readonly nombre: string;
    readonly queda: CantidadEscrita;
    readonly unidad: string;
    /** `nada`: ya no hay. `hoy`: no completa el día. `manana`: se acaba mañana. */
    readonly alcanza: 'nada' | 'hoy' | 'manana';
  }[];
}

/** Cuántos días caben en un reporte. */
export const LARGO_DEL_REPORTE = 92;

/**
 * De la sucursal del aparato. Una venta es del día en que se terminó de cobrar, y lo devuelto se resta el día en
 * que se devolvió, aunque la venta sea de otro: igual que en el corte.
 */
export interface ReporteDePeriodo {
  /** `AAAA-MM-DD`, los dos incluidos: los que se pidieron, ya acomodados. */
  readonly desde: string;
  readonly hasta: string;
  /** `antesCentavos`: el mismo día una semana antes. Todo sin propina. */
  readonly dias: readonly {
    readonly dia: string;
    readonly ventaCentavos: number;
    readonly antesCentavos: number;
  }[];
  /** Todos, del que más vendió al que menos. Sin lo que se regaló, que va en `noSeCobro`. */
  readonly platillos: readonly {
    readonly nombre: string;
    readonly seccion: string;
    readonly vendidos: number;
    readonly ventaCentavos: number;
    /** Lo que costaba cuando se pidió, no lo de hoy. Nulo: de alguno no se supo. */
    readonly insumosCentavos: number | null;
  }[];
  readonly meseros: readonly {
    readonly nombre: string;
    /** Cuentas que atendió, también para llevar. */
    readonly mesas: number;
    readonly ventaCentavos: number;
    readonly propinaCentavos: number;
  }[];
  /** Vacío si llega hasta hoy o ayer y quien lo pide todavía tiene que contar a ciegas su caja (`ReglasDeCaja.aCiegas`). */
  readonly formas: readonly { readonly forma: string; readonly montoCentavos: number }[];
  readonly noSeCobro: readonly {
    readonly clase: 'descuento' | 'cortesia' | 'cancelacion';
    readonly motivo: string;
    readonly veces: number;
    readonly montoCentavos: number;
  }[];
}
