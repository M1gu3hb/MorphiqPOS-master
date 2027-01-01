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
  /** La hora del servidor. Sólo con `con: 'horas'`. */
  readonly ahora?: string;
  readonly horas?: HorasDelReporte;
  readonly costumbre?: CostumbreDelNegocio;
}

/** Lo que además se puede pedir, para «El día». */
export type AdemasEnElReporte = 'horas' | 'costumbre';

export interface VentaDeUnaHora {
  /** De 0 a 23, en el reloj del negocio. */
  readonly hora: number;
  readonly ventaCentavos: number;
}

/** El periodo por dentro, con `con: 'horas'`. */
export interface HorasDelReporte {
  /** En la que se cuentan las horas y los días. */
  readonly zona: string;
  /** A qué hora empieza un día nuevo, de 0 a 23. */
  readonly cambiaALas: number;
  /** Desde la hora en que cambia el día. Las que no tuvieron nada no salen; todas suman lo de `dias`. */
  readonly horas: readonly VentaDeUnaHora[];
  /** Lo que se llevaba un día antes a esta misma hora. Nulo si el periodo no llega hasta hoy. */
  readonly antesAEstaHoraCentavos: number | null;
  /** Cuántas se cobraron en una mesa, y cuánta gente había en ellas. */
  readonly enMesa: { readonly cuentas: number; readonly personas: number };
  /** Lo que dura una mesa, de que se abre a que se cobra, en promedio. Nulo: no se ha cobrado ninguna. */
  readonly estanciaMinutos: number | null;
  /** De que se manda a que llega a la mesa, en promedio. Nulo: nadie ha marcado ninguna como servida. */
  readonly comanda: { readonly segundos: number } | null;
  /** Desde qué minuto una comanda va tarde. */
  readonly tardeMinutos: number;
}

/** Cómo le suele ir, con `con: 'costumbre'`. */
export interface CostumbreDelNegocio {
  /** Cuántas cuentas se cobraron cada día, y una semana antes. En el orden de `dias`. */
  readonly cuentas: readonly { readonly cobradas: number; readonly antes: number }[];
  /**
   * Lo que se vende a cada hora en un día como hoy: el promedio de sus últimas `veces`, de las cuatro semanas de atrás.
   * Nulo si todavía no hay con qué.
   */
  readonly unDiaComoHoy: { readonly veces: number; readonly horas: readonly VentaDeUnaHora[] } | null;
  /** Qué tan lleno está el salón, sin contar hoy. Nulo: todavía no se cobra ninguna mesa. */
  readonly salon: SalonDeCostumbre | null;
}

export interface SalonDeCostumbre {
  /** De cuántas semanas es el promedio: ocho, o las que lleve. */
  readonly semanas: number;
  /** `dia`: del lunes, 1, al domingo, 7. `lleno`: de cada cien mesas, cuántas. Las horas vacías no salen. */
  readonly horas: readonly { readonly dia: number; readonly hora: number; readonly lleno: number }[];
}
