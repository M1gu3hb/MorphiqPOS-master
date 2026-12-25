/** Quien espera mesa en la puerta. */

export interface GrupoEnEspera {
  readonly id: string;
  readonly nombre: string;
  readonly personas: number;
  /** ISO: a qué hora llegó. */
  readonly llego: string;
}

/** Los que siguen esperando hoy, por orden de llegada. */
export interface ListaDeEspera {
  readonly grupos: readonly GrupoEnEspera[];
  /** La hora del servidor, para decir cuánto llevan. */
  readonly ahora: string;
}
