/**
 * Lo que comparten recetas, inventario, conteo, compras y proveedores.
 *
 * La cantidad viaja como texto y siempre en la unidad base del insumo; la pantalla convierte: «1.5 kg» → '1500'.
 * Nulo nunca es cero: sin costo es nulo y la pantalla dice «sin costo».
 */

/** Gramos, mililitros o piezas. Kilos y litros son sólo cómo se escribe. */
export type UnidadBase = 'g' | 'ml' | 'pieza';

/** Decimal en texto, hasta cuatro decimales, en la unidad base: '1250.5'. */
export type CantidadEscrita = string;

/** Diezmilésimas de centavo por unidad base, entero: la leche a 2.4 centavos el mililitro es 24000. */
export type CostoPorUnidad = number;

/** Cómo viene cuando se compra: «Caja», trae '12000'. La usada más recientemente va primero. */
export interface Presentacion {
  readonly id: string;
  readonly nombre: string;
  readonly trae: CantidadEscrita;
}

/** `poco`: no llega a la próxima compra. `nada`: cero o menos. `sin_cuenta`: no se le lleva existencia. */
export type NivelDeInsumo = 'bien' | 'poco' | 'nada' | 'sin_cuenta';

export interface InsumoCorto {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: UnidadBase;
  /** Puede ser negativa: se vendió más de lo que decía haber. Nula: no se le lleva cuenta. */
  readonly existencia: CantidadEscrita | null;
  readonly costo: CostoPorUnidad | null;
  readonly nivel: NivelDeInsumo;
}

export interface QuienLoHizo {
  readonly id: string;
  readonly nombre: string;
}

/** Hasta cuándo se deshace sin PIN de gerencia; después, con PIN. O por qué ya no se puede. */
export type ComoSeDeshace = { readonly sinPinHasta: string } | { readonly no: string };

/** Lo que devuelve todo lo que mueve existencia o dinero. Se deshace con `deshacer-operacion`. */
export interface OperacionHecha {
  readonly operacionId: string;
  readonly deshacer: ComoSeDeshace;
}
