import { CERO, sumar, type Centavos } from '../dinero/index.ts';
import { exigirMotivo } from '../motivo.ts';

/**
 * Cortesía de la casa: un platillo que se sirve y no se cobra. Es el renglón entero, y sigue en la cuenta
 * con su valor: se ve en el papel, gasta insumos y sale en el reporte como lo que se dejó de cobrar.
 *
 * Quién puede darla y en qué momento lo dice `permisoParaCambiar`, de la cocina.
 */

export interface Cortesia {
  readonly motivo: string;
  /** Quién la autorizó con su PIN, o la dio si es de gerencia. */
  readonly autorizoId: string;
}

export interface RenglonDeLaCuenta {
  /** Lo que vale el renglón en la carta, se cobre o no. */
  readonly valorCentavos: Centavos;
  readonly cortesia: Cortesia | null;
}

/** Los de la pantalla, a un toque. */
export const MOTIVOS_DE_CORTESIA = [
  'Cortesía de la casa',
  'Cumpleaños',
  'Compensar un error',
  'Invitado de la casa',
] as const;

/** La cortesía con que queda el renglón. Si ya lo era, la primera: un segundo toque no cambia quién la dio. */
export function darCortesia(actual: Cortesia | null, nueva: Cortesia): Cortesia {
  if (actual !== null) return actual;
  return { ...nueva, motivo: exigirMotivo(nueva.motivo, 'Elige el motivo: queda en el reporte.') };
}

/** Lo que el renglón suma a la cuenta. En cero, tampoco carga con el descuento de los demás. */
export function importeACobrar(renglon: RenglonDeLaCuenta): Centavos {
  return renglon.cortesia === null ? renglon.valorCentavos : CERO;
}

/** Lo que se dejó de cobrar por cortesías. Sale de los renglones: quitar una lo baja solo. */
export function valorDeLasCortesias(renglones: readonly RenglonDeLaCuenta[]): Centavos {
  return sumar(...renglones.filter((r) => r.cortesia !== null).map((r) => r.valorCentavos));
}
