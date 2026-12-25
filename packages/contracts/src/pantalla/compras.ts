import type { CantidadEscrita, OperacionHecha, Presentacion, UnidadBase } from './almacen.ts';

/** La nota del proveedor, el gasto suelto y lo que se debe. Las fechas son días del negocio: '2026-12-23'. */

export const FORMAS_DE_PAGAR = ['efectivo', 'transferencia', 'tarjeta', 'de_su_bolsa'] as const;
export type FormaDePagar = (typeof FORMAS_DE_PAGAR)[number];

/** Una caja abierta de donde se puede pagar, con lo que debería tener. */
export interface CajaQuePaga {
  readonly id: string;
  readonly nombre: string;
  /** Nulo: el negocio la cuenta a ciegas y a quien pregunta no se le dice. */
  readonly efectivoCentavos: number | null;
}

/** La nota casi llena: lo que ese proveedor siempre trae, cuánto conviene hoy y a su último precio. */
export interface NotaPropuesta {
  readonly proveedor: { readonly id: string; readonly nombre: string; readonly diasDeCredito: number };
  readonly renglones: readonly {
    readonly insumoId: string;
    readonly nombre: string;
    readonly unidad: UnidadBase;
    readonly presentaciones: readonly Presentacion[];
    readonly presentacionId: string | null;
    readonly cuantas: CantidadEscrita;
    /** Lo que costó una la última vez. Sin presentación: el kilo, el litro o la pieza. */
    readonly ultimoCentavos: number | null;
  }[];
  /** Vacío: ninguna está abierta. */
  readonly cajas: readonly CajaQuePaga[];
}

/** Lo que cambió de precio contra la última vez, y a qué platillos les pega. */
export interface CambioDePrecio {
  readonly insumoId: string;
  readonly nombre: string;
  readonly antesCentavos: number;
  readonly ahoraCentavos: number;
  /** Por cuánto: '1000' es «el kilo». */
  readonly por: CantidadEscrita;
  /** El que más pierde, primero. */
  readonly platillos: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly margenAntesPb: number;
    readonly margenAhoraPb: number;
    readonly precioParaQuedarIgualCentavos: number;
  }[];
}

export interface CompraRegistrada extends OperacionHecha {
  readonly compraId: string;
  readonly totalCentavos: number;
  readonly quedaADeberCentavos: number;
  readonly cambios: readonly CambioDePrecio[];
}

export interface GastoRegistrado extends OperacionHecha {
  readonly gastoId: string;
  readonly quedaADeberCentavos: number;
}

export interface CategoriaDeGasto {
  readonly id: string;
  readonly nombre: string;
}

/** Cada cuándo toca: un día de la semana, del 1 al 7, o un día del mes. El 31 de un mes corto es su último día. */
export type CadaCuando = { readonly tipo: 'semana' | 'mes'; readonly dia: number };

/** Renta, luz, gas. Se propone con lo de la última vez y siempre se confirma: nunca se anota solo. */
export interface GastoFijo {
  readonly id: string;
  readonly concepto: string;
  readonly categoriaId: string | null;
  readonly ultimoCentavos: number | null;
  readonly cada: CadaCuando;
}

export interface Papel {
  readonly tipo: 'compra' | 'gasto';
  readonly id: string;
  /** Nulo: se anotó en el sistema anterior, y allá se corrige. */
  readonly operacionId: string | null;
  readonly titulo: string;
  readonly detalle: string;
  readonly fecha: string;
  readonly totalCentavos: number;
  readonly debeCentavos: number;
  readonly pago: FormaDePagar | 'varios' | 'nada';
  readonly conFoto: boolean;
  readonly deshecho: boolean;
}

export interface ComprasYGastos {
  readonly esteMes: {
    readonly comprasCentavos: number;
    readonly gastosCentavos: number;
    /** Las dos cosas. Nulo: el mes pasado no se anotó nada. */
    readonly mesPasadoCentavos: number | null;
  };
  readonly tocanHoy: readonly GastoFijo[];
  /** Quien visita hoy y todavía no ha traído lo suyo. */
  readonly vienenHoy: readonly { readonly id: string; readonly nombre: string }[];
  readonly papeles: readonly Papel[];
  /** Para pedir la página que sigue. Nulo: ya no hay más. */
  readonly sigue: string | null;
  readonly ahora: string;
}

/** Lo que se deshizo. */
export interface Deshecho extends OperacionHecha {
  /** La caja donde entró el dinero, si la que lo pagó ya se había cortado. Nulo: volvió a la suya, o no salió de ninguna. */
  readonly dineroEn: string | null;
  /** Lo que no regresó: el platillo o el insumo al que alguien le cambió el precio después, o que con sus opciones de ahora costaría cero. */
  readonly seQuedaron: readonly SeQuedo[];
}

export interface SeQuedo {
  readonly id: string;
  readonly nombre: string;
  readonly porque: 'cambio' | 'sin-precio';
}
