/** Lo que se ve y se cambia de las cajas en la configuración del negocio (P05). */

export interface CajaPuesta {
  /** Con él se le habla a esa caja. No cambia al reordenarlas ni al cambiarle el nombre. */
  readonly lugar: number;
  readonly nombre: string;
  /** Uno de `COLORES_DE_CAJA`, `#2f7d74`. Nulo si no le han puesto. */
  readonly color: string | null;
  /** Con cuánto abre ella, en centavos. Nulo: como todas. */
  readonly fondoFijoCentavos: number | null;
}

/**
 * Lo que se decide una vez sobre el dinero de las cajas: «Retiros y corte». Cambiar `retiroCentavos`, `pagan` o
 * `cancela` pide el PIN de la dueña o de administración, como el IVA.
 */
export interface ReglasDeCaja {
  /** Desde cuánto pide PIN lo que saca la caja, contando lo que ya sacó sin PIN en su turno. Cero: siempre. Nulo: nunca. */
  readonly retiroCentavos: number | null;
  /**
   * Quién le paga a proveedores con dinero de la caja sin pedir PIN. `ambos`: la caja, hasta el límite de arriba,
   * y el almacén. `caja`: cualquier cantidad.
   */
  readonly pagan: 'ambos' | 'caja' | 'almacen' | 'gerencia';
  /** Lo ya mandado a cocina: con el PIN de gerencia, o sólo gerencia desde su sesión. */
  readonly cancela: 'pin' | 'gerencia';
  /** Qué parte de la propina va a cocina, de 0 a 50 %. Cero hasta que la dueña lo decida; vale para lo que se cobre desde ahí. */
  readonly cocina: number;
  /** Lo que cobra el banco, en centésimas de punto (350 es 3.5 %), hasta 1000. Nulo si no se ha puesto. */
  readonly comision: number | null;
  /** En qué sale el corte. */
  readonly sale: 'ambos' | 'papel' | 'pdf';
  /** Si la caja ve los costos. */
  readonly costos: boolean;
  /** Quien lleva la caja la cuenta sin ver lo que debe haber, hasta que dice cuánto contó. Apagado de fábrica. */
  readonly aCiegas: boolean;
}

/** La respuesta de `cajas` y de todo lo que las cambia. */
export interface CajasDelNegocio {
  /** Las que hay en esta sucursal, en su orden. */
  readonly cajas: readonly (CajaPuesta & {
    /** Abierta: no se puede quitar hasta hacer su corte. */
    readonly abierta: boolean;
  })[];
  /** Las que se quitaron. `agregar-caja` con su `lugar` las regresa como estaban. */
  readonly quitadas: readonly CajaPuesta[];
  /** Cuántas caben en una sucursal. */
  readonly tope: number;
  /** Con cuánto abren todas, en centavos. Es uno para todo el negocio. Nulo si no se ha fijado. */
  readonly fondoFijoCentavos: number | null;
  readonly reglas: ReglasDeCaja;
}
