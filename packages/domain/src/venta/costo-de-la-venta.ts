/**
 * ¿Se sabe lo que costó esta venta? Un platillo sin receta se guarda con costo cero, y de ahí salía
 * «100 % de margen»: la cifra más bonita del tablero y la única que seguro es falsa. Costo cero, o
 * ausente, en una venta CON importe es costo desconocido.
 *
 * Una sola regla para el historial, el tablero, los registros y lo que se exporta. Sólo mira el
 * signo: sirve igual en pesos que en centavos.
 */

type Cantidad = number | bigint | string | null | undefined;

/** Lo que el servidor dice por renglones: todos con costo, ninguno o sólo algunos. */
export const ESTADOS_DEL_COSTO = ['conocido', 'sin_receta', 'receta_incompleta'] as const;
export type EstadoDelCosto = (typeof ESTADOS_DEL_COSTO)[number];

function comoNumero(valor: Cantidad): number {
  return valor === null || valor === undefined ? 0 : Number(valor);
}

/**
 * Un costo que no llega (`undefined`) es «este puesto no ve costos», y no se le dice «sin receta».
 * Uno nulo sí es «no hay costo».
 */
export function costoDeLaVentaEsDesconocido(total: Cantidad, costo: Cantidad): boolean {
  if (costo === undefined) return false;
  return comoNumero(total) > 0 && !(comoNumero(costo) > 0);
}
