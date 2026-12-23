/** Lo que se ve y se cambia de las cajas en la configuración del negocio (P05). */

export interface CajaPuesta {
  /** Con él se le habla a esa caja. No cambia al reordenarlas ni al cambiarle el nombre. */
  readonly lugar: number;
  readonly nombre: string;
  /** El nombre del color, el que le puso la pantalla. Nulo si no le han puesto. */
  readonly color: string | null;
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
  /** Con cuánto abren siempre, en centavos. Es uno para todo el negocio. Nulo si no se ha fijado. */
  readonly fondoFijoCentavos: number | null;
}
