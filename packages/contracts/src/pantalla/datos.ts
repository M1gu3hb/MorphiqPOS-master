import type { OperacionHecha } from './almacen.ts';

/** Los datos del negocio: sacarlos, traer una carta y empezar en ceros (P12). */

export const LO_QUE_SE_SACA = ['carta', 'clientes', 'ventas'] as const;
export type LoQueSeSaca = (typeof LO_QUE_SE_SACA)[number];

export interface CuantosHay {
  /** Cobradas, contando las que se devolvieron. */
  readonly ventas: number;
  readonly abiertas: number;
  /** Cajas ya cortadas. */
  readonly cortes: number;
  readonly carta: number;
  readonly mesas: number;
  readonly equipo: number;
  readonly clientes: number;
}

/** La respuesta de `datos`. Cuenta el negocio entero, con todas sus sucursales. */
export interface DatosDelNegocio {
  /** Lo que hay que escribir para dejar en ceros. */
  readonly nombre: string;
  readonly hay: CuantosHay;
  /** No queda nada vendido, ni abierto, ni una caja. */
  readonly enCeros: boolean;
  /** El número del ticket que sigue en esta sucursal. */
  readonly siguiente: number;
  /** Desde cuándo vende de verdad. Con esto ya no se deja en ceros. Nulo: sigue en pruebas. */
  readonly desde: string | null;
  /** La última carta que se trajo, si no se ha deshecho. Se deshace con `deshacer-operacion`. */
  readonly traida: OperacionHecha | null;
}

/** Una tabla lista para Excel: el primer renglón son los títulos. El dinero va en pesos, con dos decimales. */
export type TablaParaExcel = readonly (readonly (string | number)[])[];

/** La respuesta de `sacar-datos`: sólo las que se pidieron. */
export type DatosSacados = Readonly<Partial<Record<LoQueSeSaca, TablaParaExcel>>>;

/** La respuesta de `traer-carta`. */
export interface CartaTraida {
  readonly nuevos: number;
  readonly cambiaron: number;
  readonly hecho: OperacionHecha;
}

/** La respuesta de `dejar-en-ceros`. */
export interface QuedoEnCeros {
  /** De quién fue el PIN. */
  readonly autorizo: string;
  /** Lo que se fue. */
  readonly habia: Pick<CuantosHay, 'ventas' | 'abiertas' | 'cortes'>;
}
