import type { FormaCobrada } from './cuenta.ts';

/** Encontrar una venta (P15): la lista y su búsqueda. El ticket entero se pide aparte. */

/** `parte`: se regresó algo y lo demás sigue cobrado. `cancelada`: nunca se cobró. */
export type EstadoDeVenta = 'abierta' | 'cobrada' | 'parte' | 'devuelta' | 'cancelada';

/** En qué coincidió un pedazo de lo que se buscó. En este orden importan: primero lo que coincide por folio. */
export const COINCIDE_POR = ['folio', 'mesa', 'monto', 'telefono', 'persona', 'platillo', 'forma'] as const;
export type CoincidePor = (typeof COINCIDE_POR)[number];

/** Un renglón de la lista: lo justo para reconocerla. */
export interface VentaEnLista {
  readonly cuentaId: string;
  /** Listo para pintar. Vacío mientras no se cobra. */
  readonly folio: string;
  readonly estado: EstadoDeVenta;
  /** De qué mesa. Primero la que lleva la cuenta; las demás, las que iban unidas a ella: «mesa 2, con la 4». */
  readonly mesas: readonly number[];
  readonly paraLlevar: { readonly numero: number; readonly nombre: string | null } | null;
  /** Cuándo se cobró. De una abierta, la última vez que cambió. */
  readonly cuando: string;
  readonly atiende: string | null;
  readonly cobro: string | null;
  /** Lo consumido, sin la propina. */
  readonly totalCentavos: number;
  readonly propinaCentavos: number;
  /** De una abierta, lo que falta por cobrar. De las demás, cero. */
  readonly faltaCentavos: number;
  /** Lo que ya se regresó: de lo consumido y, aparte, de la propina. */
  readonly devueltoCentavos: number;
  readonly propinaDevueltaCentavos: number;
  /** Vacío también para quien todavía tiene que contar a ciegas su caja (`ReglasDeCaja.aCiegas`). */
  readonly metodos: readonly FormaCobrada[];
  /** «Arrachera, 2 Agua y 3 más». Si se buscó un platillo, ése va primero. */
  readonly dice: string;
  /** En qué coincidió, para resaltarlo. Vacío sin búsqueda. */
  readonly coincide: readonly CoincidePor[];
}

/** Lo que se cobró y se devolvió de un ticket. */
type LoCobrado = 'totalCentavos' | 'propinaCentavos' | 'devueltoCentavos' | 'propinaDevueltaCentavos';

/**
 * Un renglón, como llega en la lista. A quien todavía tiene que contar a ciegas su caja no se le dice cuánto se cobró de
 * cada uno, porque sumados dan lo que debe haber: se ve al abrir el ticket, que es donde se corrige o se devuelve.
 */
export type VentaDeLaLista = Omit<VentaEnLista, LoCobrado> & { readonly [K in LoCobrado]: number | null };

/**
 * Lo que suma todo lo que se pidió, no sólo la página. A quien todavía tiene que contar a ciegas su caja no se le dice
 * cuánto suma lo cobrado ni lo devuelto: esas cantidades van nulas.
 */
export interface LoQueSumanLasVentas {
  readonly cuantas: number;
  /** Lo consumido de lo que se cobró, sin propina y sin quitarle lo devuelto. */
  readonly cobradoCentavos: number | null;
  readonly propinaCentavos: number | null;
  readonly devueltoCentavos: number | null;
  readonly propinaDevueltaCentavos: number | null;
  /**
   * Lo que se regresó ese día, de ventas de cualquier día. Lo cobrado menos esto es la venta que dicen el corte y el
   * reporte; `devueltoCentavos` es de las ventas de la lista, aunque se haya devuelto después. Nulo si no se ve un
   * día entero: buscando, con filtro o de todos los días.
   */
  readonly regresadoEseDia: { readonly consumoCentavos: number; readonly propinaCentavos: number } | null;
  /** Lo que les falta a las abiertas. */
  readonly porCobrarCentavos: number;
  /** Cuántas hay de cada una, sin contar el `estado` que se haya pedido: son los números de las pestañas. */
  readonly porEstado: Readonly<Record<EstadoDeVenta, number>>;
}

/** Hasta dónde ve quien pregunta: lo que atendió o cobró, lo de hoy de su sucursal, o todo lo de su sucursal. */
export type AlcanceDeVentas = 'suyas' | 'hoy' | 'todas';

/** La respuesta de `ventas`. */
export interface VentasEnPantalla {
  readonly alcance: AlcanceDeVentas;
  /** El día de trabajo que se está viendo, `AAAA-MM-DD`. Nulo: todos. */
  readonly dia: string | null;
  /**
   * Las abiertas y luego lo más reciente. Buscando, primero las que coinciden por folio, por mesa y por monto.
   */
  readonly ventas: readonly VentaDeLaLista[];
  /** Con esto, en `despuesDe`, se pide la página que sigue. Nulo: ya no hay más. */
  readonly siguiente: string | null;
  readonly suman: LoQueSumanLasVentas;
  /** Al volver a preguntar con ella, si nada cambió contesta `{ igual: true }`. */
  readonly huella: string;
}

/** Nada ha cambiado desde esa `huella`. */
export interface VentasIgual {
  readonly igual: true;
}
