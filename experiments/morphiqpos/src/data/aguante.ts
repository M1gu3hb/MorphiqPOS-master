// CUÁNTO SE AGUANTA UNA RESPUESTA. Preguntar cómo va algo sólo lee: si se pierde, se deja de esperar antes y se repite pronto, y nadie
// se queda un cuarto de minuto con lo viejo por un tropiezo del internet. Lo que cambia algo no usa esto: espera sus diez segundos.

/** Lo más que se espera una respuesta (ms). */
export const TOPE = 10_000
/** Lo que se espera una pregunta cuando todo va bien (ms). */
const LO_NORMAL = 6000
/**
 * Se perdió una sola, después de esperarla: cuánto se deja pasar para repetirla (ms). Desde la segunda seguida cada quien espera más, como
 * siempre. La que falla al instante no cuesta nada, y repetirla enseguida caería en el mismo tropiezo.
 */
export const PRONTO = 1000

/**
 * Con el servidor lento para todos, dejar de esperar siempre a la misma hora sería no enterarse nunca: después de una perdida se le
 * espera hasta el tope, y mientras siga tardando, también.
 */
export function creaAguante() {
  let tardo = 0
  let perdidas = 0
  let espero = 0
  return {
    /** Lo que se le espera a la que va a salir (ms). */
    cuanto: () => (perdidas ? TOPE : Math.min(TOPE, Math.max(LO_NORMAL, 2 * tardo))),
    /** Contestó, aunque sea que no. */
    llego(ms: number) {
      tardo = ms
      perdidas = 0
    },
    /** `ms`: lo que se le esperó. */
    sePerdio(ms: number) {
      espero = ms
      perdidas++
    },
    /** Se perdió la última, nada más ésa, y se le esperó: se repite pronto. */
    sePuedePronto: () => perdidas === 1 && espero >= PRONTO,
  }
}
