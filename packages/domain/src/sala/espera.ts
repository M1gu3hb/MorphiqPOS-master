/**
 * La lista de espera: cuántos minutos se le dicen a la gente y por dónde puede pasar cada grupo.
 *
 * El tiempo se calcula con lo que de verdad dura una mesa; no se inventa. Va por tamaño de grupo: se
 * cuentan los que están adelante y necesitan una mesa así, y las mesas en que caben. No adivina si
 * se van a unir dos mesas ni si la cocina va lenta: eso lo decide quien mira el salón.
 */

export interface ColaDeEspera {
  /** Lo que dura una mesa, en minutos: la mediana de las ya terminadas. */
  readonly medianaMinutos: number;
  /** Grupos adelante que necesitan una mesa de este tamaño. */
  readonly gruposDelante: number;
  /** Mesas en que cabe este grupo y que hoy se pueden usar. */
  readonly mesasCompatibles: number;
  /** De ésas, las que están libres ahora. */
  readonly mesasLibres: number;
}

/** Los minutos de espera: cero si hay mesa ya, y `null` («no se sabe») si no hay con qué calcular. */
export function estimarEspera(cola: ColaDeEspera): number | null {
  // Escrito al revés a propósito: un dato que no es número tampoco pasa.
  if (!(cola.mesasCompatibles > 0)) return null;
  // Los de adelante se quedan con las libres. Si aún sobra una, es suya, haya historial o no.
  const enCola = cola.gruposDelante - cola.mesasLibres;
  if (enCola < 0) return 0;
  if (!(cola.medianaMinutos > 0)) return null;
  // Los demás esperan por tandas de mesas.
  return (Math.floor(enCola / cola.mesasCompatibles) + 1) * cola.medianaMinutos;
}

export const ESTADOS_ESPERA = ['esperando', 'avisado', 'sentado', 'abandono'] as const;
export type EstadoEspera = (typeof ESTADOS_ESPERA)[number];

/** Se puede sentar sin avisar (están ahí parados). De `sentado` y `abandono` ya no se sale. */
const TRANSICIONES: Readonly<Record<EstadoEspera, readonly EstadoEspera[]>> = {
  esperando: ['avisado', 'sentado', 'abandono'],
  avisado: ['sentado', 'abandono'],
  sentado: [],
  abandono: [],
};

/** Recibe texto porque el estado viene de la base: uno desconocido no abre ninguna puerta. */
export function esTransicionDeEsperaValida(desde: string, hasta: string): boolean {
  if (!Object.hasOwn(TRANSICIONES, desde)) return false;
  return TRANSICIONES[desde as EstadoEspera].includes(hasta as EstadoEspera);
}
