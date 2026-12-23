import type { FormaDePago } from './cuenta.ts';

/** Lo que se decide una vez de la venta y el cobro, en la configuración del negocio (P03). */

/** Los puestos a los que se les pone tope de descuento. La dueña no tiene. */
export type PuestoConTope = 'mesero' | 'cajero' | 'gerente' | 'administrador';

export interface TopeDeDescuento {
  /** En puntos base: 1000 es 10 %. Cero: siempre pide el PIN de alguien con más tope. */
  readonly puntosBase: number;
  /** Además, hasta cuánto dinero, en centavos. Nulo: sólo el porcentaje. */
  readonly centavos: number | null;
}

/** La respuesta de `ajustes-de-venta` y de `fijar-ajustes-de-venta`. */
export interface AjustesDeVenta {
  /** El de las cuentas que se abran desde ahora. Las abiertas siguen con el suyo. */
  readonly iva: {
    /** 0, 800 o 1600: sin IVA, 8 % o 16 %. */
    readonly puntosBase: number;
    /** `true`: el precio de la carta ya lo trae. `false`: se suma aparte. */
    readonly incluido: boolean;
  };
  /** Con qué se puede pagar. Siempre hay una por lo menos. */
  readonly formasDePago: readonly FormaDePago[];
  /** `piso`: también los meseros, a su nombre; el dinero entra a una caja abierta. */
  readonly cobran: 'piso' | 'caja';
  /** Si una cuenta se puede dividir entre personas. */
  readonly dividir: boolean;
  readonly propina: {
    readonly activa: boolean;
    /** Los porcentajes que se ofrecen, de menor a mayor: `[10, 15, 20]`. */
    readonly sugeridas: readonly number[];
  };
  readonly descuentos: {
    readonly activos: boolean;
    /** Hasta cuánto descuenta cada puesto sin pedir PIN. */
    readonly topes: Readonly<Record<PuestoConTope, TopeDeDescuento>>;
  };
}
