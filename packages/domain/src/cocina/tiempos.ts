/** Cuánto lleva una comanda en la cocina y cuándo va atrasada. */

export type Urgencia = 'bien' | 'alerta' | 'mal';

export interface MetaDeCocina {
  /** Desde este minuto hay que apurarse. */
  readonly alertaMinutos: number;
  /** Desde este minuto va atrasada. */
  readonly atrasadaMinutos: number;
}

/** Las de la pantalla. El negocio puede poner las suyas. */
export const META_DE_COCINA: MetaDeCocina = { alertaMinutos: 8, atrasadaMinutos: 14 };

const MINUTO = 60_000;

/**
 * Milisegundos en la cocina. Cuentan desde que se MANDÓ: lo que se guardó para después no se atrasa
 * mientras espera su turno. Se detienen cuando sale (`listaEn`); si regresa, `listaEn` vuelve a `null` y
 * la cuenta sigue desde el principio, porque la mesa sigue esperando.
 *
 * Un reloj desajustado puede dar una hora anterior: entonces es cero.
 */
export function tiempoEnCocina(mandadaEn: Date, listaEn: Date | null, ahora: Date): number {
  return Math.max(0, (listaEn ?? ahora).getTime() - mandadaEn.getTime());
}

export function urgenciaDe(milisegundos: number, meta: MetaDeCocina = META_DE_COCINA): Urgencia {
  if (milisegundos >= meta.atrasadaMinutos * MINUTO) return 'mal';
  return milisegundos >= meta.alertaMinutos * MINUTO ? 'alerta' : 'bien';
}
