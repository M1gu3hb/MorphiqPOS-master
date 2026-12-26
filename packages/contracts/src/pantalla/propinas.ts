import type { FormaDePago } from './cuenta.ts';

/**
 * De quién es la propina. `persona`: de quien atendía la mesa al cobrarse. `cocina`: la parte que la dueña
 * decidió. `sin_asignar`: de lo que se cobró para llevar, o antes de que esto se anotara.
 */
export type ParaQuienEsLaPropina = 'persona' | 'cocina' | 'sin_asignar';

/** Lo que le toca a cada quien: lo que se le debe, de cualquier día, y lo que ya se le dio de eso. */
export interface PropinaDePersona {
  readonly para: ParaQuienEsLaPropina;
  /** Sólo si es de una persona. */
  readonly persona: { readonly id: string; readonly nombre: string } | null;
  /** De cuántas cuentas salió. */
  readonly cuentas: number;
  readonly tocaCentavos: number;
  /** Por dónde entró. La de tarjeta también se entrega en efectivo. Vacío para quien le falta contar a ciegas. */
  readonly de: readonly { readonly metodo: FormaDePago; readonly centavos: number }[];
  readonly entregadoCentavos: number;
  readonly faltaCentavos: number;
  /** La última que se le dio desde esta caja: se deshace con `deshacer-movimiento`. */
  readonly ultimaEntregaId: string | null;
}

/** La respuesta de `propinas` y de todo lo que las cambia. */
export interface PropinasEnPantalla {
  /** Primero las personas, de más a menos; luego cocina y al final lo que no tiene dueño. */
  readonly propinas: readonly PropinaDePersona[];
  /** Las cuentas de lo que está sin asignar, para dárselo a alguien. La más reciente primero, hasta cien. */
  readonly sinAsignar: readonly {
    readonly cuentaId: string;
    readonly folio: string;
    /** Nula si fue para llevar. */
    readonly mesa: number | null;
    readonly hora: string;
    readonly centavos: number;
  }[];
}
