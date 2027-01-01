import type { FormaDePago } from './cuenta.ts';

/** Lo que se decide una vez de la venta y el cobro, en la configuración del negocio (P03). */

/** Los puestos a los que se les pone tope de descuento. La dueña no tiene. */
export type PuestoConTope = 'mesero' | 'cajero' | 'gerente' | 'administrador';

/** Quién elige la propina al cobrar. `cliente`: la caja y el cliente. `todos`: también el mesero. */
export type EligePropina = 'cliente' | 'caja' | 'todos';

/** Con qué se empieza al dividir una cuenta: partes iguales, o cada quien lo suyo. */
export type AlDividir = 'iguales' | 'platillos';

export interface TopeDeDescuento {
  /** En puntos base: 1000 es 10 %. Cero: siempre pide el PIN de alguien con más tope. */
  readonly puntosBase: number;
  /** Además, hasta cuánto dinero, en centavos. Nulo: sólo el porcentaje. */
  readonly centavos: number | null;
}

/** Para qué se pide un motivo al vender. Los de la merma son de `motivos-de-merma`. */
export type ParaQueElMotivo = 'cancelar' | 'descuento' | 'cortesia';

/** Los que se ofrecen, en ese orden. Nulo: el negocio no ha tocado los suyos y valen los de siempre. */
export type MotivosDeLaVenta = Readonly<Record<ParaQueElMotivo, readonly string[] | null>>;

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
  readonly alDividir: AlDividir;
  /**
   * Si al cobrar en efectivo se puede decir con qué billetes pagaron y qué se dio de cambio. Apagado de fábrica. Lo
   * mismo al abrir la caja, al sacar o meter dinero y al devolver. Nunca hace falta para cobrar.
   */
  readonly anotarBilletes: boolean;
  /**
   * La terminal va aparte: al cobrar con tarjeta, la caja dice si pasó o no. Apagado de fábrica: la tarjeta se anota de un toque.
   * Lo hace valer la pantalla. Lo que quedó por aclarar se resuelve igual con él apagado.
   */
  readonly cobroConTerminal: boolean;
  readonly propina: {
    readonly activa: boolean;
    /** Los porcentajes que se ofrecen, de menor a mayor: `[10, 15, 20]`. */
    readonly sugeridas: readonly number[];
    /** La que ya sale puesta al cobrar, siempre una de las `sugeridas`. Nula: ninguna. */
    readonly puesta: number | null;
    /** Lo hace valer la pantalla: al cobrar llega cuánto se dejó, no quién lo escogió. */
    readonly elige: EligePropina;
  };
  /** Se ofrecen al cancelar, al descontar y al invitar. Quien cobra puede escribir otro. */
  readonly motivos: MotivosDeLaVenta;
  /** Las que hoy tienen algo pedido sin cobrar, de todo el negocio. Dos mesas unidas son una. No se guarda. */
  readonly cuentasAbiertas: number;
  readonly descuentos: {
    readonly activos: boolean;
    /** Hasta cuánto descuenta cada puesto sin pedir PIN. */
    readonly topes: Readonly<Record<PuestoConTope, TopeDeDescuento>>;
  };
}
