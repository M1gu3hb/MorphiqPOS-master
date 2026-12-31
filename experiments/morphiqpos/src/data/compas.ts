// EL COMPÁS: cada cuánto se le pregunta al servidor si algo cambió, y en qué momento. Cada llamada lo enciende un rato, y ese rato
// se cobra: si todos los aparatos preguntan al mismo tiempo, se enciende una sola vez para todos. El momento sale del reloj del
// servidor, que es el mismo para todos; el de cada aparato puede ir adelantado o atrasado.

/** Cada cuánto (ms). Sumando lo que tarda en ir y venir, lo que hizo otro se ve en menos de cinco segundos. */
export const COMPAS = 4500
/** Si la que sigue cae tan cerca de la que acaba de salir, es la misma (ms). */
const PEGADAS = 400
/** Si la respuesta tardó tanto que ya pasó la hora de la siguiente, cuánto se le deja respirar al servidor (ms). */
const RESPIRO = 1000
/** De cuántas llamadas se saca la diferencia con el reloj del servidor. */
const MEDIDAS = 5

export function creaCompas(ahora: () => number) {
  let salio = -Infinity
  let medidas: readonly number[] = []
  return {
    /** Empieza una vuelta. Devuelve cómo decir a qué hora del servidor llegó allá. */
    sale() {
      const esta = ahora()
      salio = esta
      return (alla: number) => {
        if (Number.isFinite(alla)) medidas = [...medidas, alla - esta].slice(-MEDIDAS)
      }
    },
    /** Cuánto falta para que salga la siguiente (ms). Si todavía no se sabe la hora del servidor, lo que dura una vuelta. */
    falta(): number {
      if (!medidas.length) return COMPAS
      if (ahora() - salio >= COMPAS) return RESPIRO
      // Lo que una llamada se tarda de más sólo suma: la medida más chica es la que menos se equivoca.
      const falta = COMPAS - ((ahora() + Math.min(...medidas)) % COMPAS)
      return ahora() + falta - salio < PEGADAS ? falta + COMPAS : falta
    },
  }
}
