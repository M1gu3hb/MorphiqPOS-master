import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { atiendeElPiso } from '../permiso.ts';

/**
 * Por dónde va un platillo en la cocina, y con él su comanda y su mesa. La comanda y la mesa no tienen
 * estado propio: se calculan siempre de sus platillos, así no pueden decir otra cosa.
 */

/** En orden: cada uno va después del anterior. */
export const ESTADOS_DE_PLATILLO = ['pendiente', 'en_preparacion', 'listo', 'entregado', 'cancelado'] as const;

export type EstadoDePlatillo = (typeof ESTADOS_DE_PLATILLO)[number];

const EN_PALABRAS: Readonly<Record<EstadoDePlatillo, string>> = {
  pendiente: 'por empezar',
  en_preparacion: 'en preparación',
  listo: 'listo',
  entregado: 'servido',
  cancelado: 'cancelado',
};

const rango = (estado: EstadoDePlatillo): number => ESTADOS_DE_PLATILLO.indexOf(estado);

/** Quién mueve lo que está en cocina: la cocina misma y quien atiende el piso. */
export function puedeMoverLaCocina(rol: string): boolean {
  return rol === 'cocina' || atiendeElPiso(rol);
}

/**
 * Mueve un platillo hacia adelante y dice en qué queda. Un toque repetido, o que llegó tarde cuando
 * otro ya lo adelantó, no hace nada: nunca devuelve el plato al fuego. Para eso está `regresarPlatillo`.
 */
export function avanzarPlatillo(
  desde: EstadoDePlatillo,
  hacia: 'en_preparacion' | 'listo' | 'entregado',
): EstadoDePlatillo {
  if (desde === 'cancelado') throw noSePuede('Ese platillo se canceló: ya no se prepara.', desde, hacia);
  if (rango(hacia) <= rango(desde)) return desde;
  if (hacia === 'entregado' && desde !== 'listo') {
    throw noSePuede(`Ese platillo está ${EN_PALABRAS[desde]}: se sirve cuando la cocina lo marca listo.`, desde, hacia);
  }
  return hacia;
}

/**
 * Regresa a la cocina un platillo que salió por error, o que la mesa devolvió. Sigue en la cuenta y su
 * reloj sigue desde que se mandó. Lo ya servido sólo regresa mientras la cuenta siga abierta.
 */
export function regresarPlatillo(desde: EstadoDePlatillo, cuentaAbierta: boolean): EstadoDePlatillo {
  if (desde === 'cancelado') throw noSePuede('Ese platillo se canceló: ya no se prepara.', desde, 'en_preparacion');
  if (desde === 'entregado' && !cuentaAbierta) {
    throw noSePuede('Esa cuenta ya se cerró: lo servido ya no regresa.', desde, 'en_preparacion');
  }
  return desde === 'pendiente' ? desde : 'en_preparacion';
}

function noSePuede(mensaje: string, desde: string, hacia: string): ErrorDominio {
  return new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, mensaje, { desde, hacia });
}

/**
 * Cómo queda en la cocina un platillo que se cancela en la cuenta. Entero, sale de la pantalla; si sólo
 * se quitan unas piezas, las demás siguen donde iban. Lo ya servido se queda servido: se comió.
 */
export function estadoAlCancelar(estado: EstadoDePlatillo, entero: boolean): EstadoDePlatillo {
  return entero && estado !== 'entregado' ? 'cancelado' : estado;
}

/**
 * La comanda va como su platillo más atrasado: con dos listos y uno en el fuego, no está lista. Los
 * cancelados no cuentan; si todos lo están, la comanda también. `null` si no tiene platillos.
 */
export function estadoDeLaComanda(platillos: readonly EstadoDePlatillo[]): EstadoDePlatillo | null {
  return ESTADOS_DE_PLATILLO.find((estado) => platillos.includes(estado)) ?? null;
}

/** Los estados en que la cocina ya no manda sobre la mesa. */
const MESA_FUERA_DE_COCINA: readonly string[] = ['cuenta_solicitada', 'pagada', 'cancelada', 'libre', 'limpieza'];

/**
 * El estado de la mesa después de un cambio en la cocina, según TODOS los platillos de su cuenta (los
 * de todas las estaciones y rondas). Sin nada en cocina, la mesa queda ocupada.
 *
 * La mesa que ya come sigue comiendo aunque pida otra ronda: esa ronda se ve aparte.
 */
export function mesaSegunLaCocina(mesa: string, platillos: readonly EstadoDePlatillo[]): string {
  if (MESA_FUERA_DE_COCINA.includes(mesa)) return mesa;
  const comanda = estadoDeLaComanda(platillos);
  if (comanda === null || comanda === 'entregado' || comanda === 'cancelado') return 'ocupada';
  if (mesa === 'ocupada' && platillos.includes('entregado')) return mesa;
  if (comanda === 'listo') return 'en_espera_entrega';
  const empezo = platillos.some((p) => p !== 'pendiente' && p !== 'cancelado');
  return empezo ? 'en_preparacion' : 'pedido_enviado';
}
