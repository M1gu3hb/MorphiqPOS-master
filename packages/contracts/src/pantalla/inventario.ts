import type { CantidadEscrita, InsumoCorto, Presentacion, QuienLoHizo } from './almacen.ts';

export interface InsumoEnInventario extends InsumoCorto {
  readonly categoria: string | null;
  /** El orden del estante, para contar caminando. */
  readonly lugar: { readonly id: string; readonly nombre: string } | null;
  /** `solo`: sale de lo que se gasta. Nulo: todavía no hay con qué calcularlo. */
  readonly minimo: { readonly cantidad: CantidadEscrita; readonly puesto: 'solo' | 'a_mano' } | null;
  /** Hasta dónde se llena el frasco: lo más que ha habido en 60 días. */
  readonly lleno: CantidadEscrita;
  /** Lo que se va en un día normal, con los últimos 28. Nulo: menos de una semana de datos. */
  readonly gastoDiario: CantidadEscrita | null;
  readonly diasQueAlcanza: number | null;
  readonly valorCentavos: number | null;
  /** Los tres platillos que se quedan sin salir primero. */
  readonly loUsan: readonly {
    readonly platilloId: string;
    readonly nombre: string;
    readonly alcanzaPara: number;
  }[];
  readonly proveedor: { readonly id: string; readonly nombre: string } | null;
  readonly presentaciones: readonly Presentacion[];
  /** Cuesta cero de verdad. */
  readonly gratis: boolean;
  readonly contadoEn: string | null;
  readonly version: number;
}

/** Lo que conviene comprar, agrupado por quien lo trae. */
export interface PorComprar {
  readonly proveedor: {
    readonly id: string;
    readonly nombre: string;
    /** `AAAA-MM-DD`. Nulo: no tiene día fijo. */
    readonly vieneEl: string | null;
  } | null;
  readonly renglones: readonly {
    readonly insumoId: string;
    readonly nombre: string;
    readonly presentacion: Presentacion | null;
    /** Presentaciones enteras, hacia arriba. Sin presentación, en unidad base. */
    readonly cuantas: CantidadEscrita;
    readonly costoCentavos: number | null;
    readonly porque:
      | { readonly tipo: 'no_hay' }
      | { readonly tipo: 'se_acaba'; readonly el: string }
      | { readonly tipo: 'bajo_minimo' };
  }[];
  readonly totalCentavos: number | null;
}

export interface InventarioEnPantalla {
  readonly ahora: string;
  readonly valorCentavos: number;
  /** Cuántos no entran en el valor porque no tienen costo. Se dice junto al total. */
  readonly sinCosto: number;
  /** El que se acaba primero, primero. */
  readonly insumos: readonly InsumoEnInventario[];
  readonly porComprar: readonly PorComprar[];
}

export type TipoDeMovimiento =
  | 'venta'
  | 'cancelacion'
  /** Se devolvió ya cobrado y se puede volver a vender. */
  | 'devolucion'
  | 'compra'
  | 'conteo'
  | 'merma'
  | 'consumo'
  | 'entrada'
  | 'deshecho';

export interface MovimientoDeInsumo {
  readonly id: string;
  /** Nula: lo hizo una venta o el motor viejo, y no se deshace desde aquí. */
  readonly operacionId: string | null;
  readonly cuando: string;
  readonly tipo: TipoDeMovimiento;
  /** Con signo. */
  readonly cantidad: CantidadEscrita;
  /** Lo que quedó después. */
  readonly quedo: CantidadEscrita;
  readonly valorCentavos: number | null;
  readonly quien: QuienLoHizo | null;
  /** De dónde sale: «Mesa 5», «Nota 1182 de La Huerta», «Se quemó». */
  readonly de: {
    readonly texto: string;
    readonly tipo: 'cuenta' | 'compra' | 'conteo' | 'motivo';
    readonly id: string | null;
  };
  readonly deshecho: boolean;
}

/** Del más nuevo al más viejo. Las ventas de un mismo día se juntan. */
export interface MovimientosDeInsumo {
  readonly insumo: InsumoEnInventario;
  readonly movimientos: readonly MovimientoDeInsumo[];
  /** Para pedir los que siguen. */
  readonly sigue: string | null;
}

/** Un conteo que se hizo con los dos ya unidos. Mientras valga, no se separan. */
export interface ConteoDeUnidos {
  /** Nulo, igual que quién y cuánto: es de otra sucursal, y quien pregunta no ve todo el negocio. */
  readonly operacionId: string | null;
  readonly cuando: string;
  readonly quien: QuienLoHizo | null;
  /** Se deshace desde la sucursal donde se contó. */
  readonly sucursal: { readonly id: string; readonly nombre: string };
  readonly conto: CantidadEscrita | null;
}

/** Dos insumos que eran el mismo y siguen unidos. */
export interface UnionDeInsumos {
  /** Lo que se deshace para separarlos, desde la sucursal donde se unieron. Nulo, igual que quién: es de otra. */
  readonly operacionId: string | null;
  readonly cuando: string;
  readonly quien: QuienLoHizo | null;
  readonly sucursal: { readonly id: string; readonly nombre: string };
  readonly seQueda: { readonly id: string; readonly nombre: string };
  readonly seVa: { readonly id: string; readonly nombre: string };
  /** Los que hay que deshacer antes, del más nuevo al más viejo. */
  readonly conteos: readonly ConteoDeUnidos[];
}

/** Para «Sepáralos primero». El último que se unió va primero. */
export interface InsumosUnidos {
  readonly uniones: readonly UnionDeInsumos[];
}
