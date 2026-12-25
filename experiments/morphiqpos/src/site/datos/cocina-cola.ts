import { personaActual } from '../persona'
import type { Toque } from './cocina-traducir'

// LO QUE SE TOCÓ EN COCINA Y EL SERVIDOR TODAVÍA NO CONTESTA, en orden. Vive en este aparato para que recargar o quedarse sin
// red no lo pierda. Cada uno guarda su clave de intento y la hora en que de verdad pasó; de nombres, nada: sólo ids.

const CLAVE = 'morphiqpos-toques-de-cocina'
/** Después de esto, el servicio ya es otro. */
const VIEJO = 12 * 60 * 60_000

let enMemoria: readonly Toque[] = []
/** Lo último no cupo en el aparato: vale lo de la memoria. */
let noCupo = false
function leer(): readonly Toque[] {
  if (noCupo) return enMemoria
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? '[]')
    enMemoria = Array.isArray(v) ? (v as Toque[]).filter((t) => typeof t?.clave === 'string' && Array.isArray(t.platillos) && Date.now() - t.cuando < VIEJO) : []
  } catch {
    // Sin almacenamiento, los recuerda la página mientras viva.
  }
  return enMemoria
}
function guardar(son: readonly Toque[]) {
  enMemoria = son
  try {
    if (son.length) localStorage.setItem(CLAVE, JSON.stringify(son))
    else localStorage.removeItem(CLAVE)
    noCupo = false
  } catch {
    noCupo = true
  }
}

/** Los de quien está dentro. Los de otra persona ni se enseñan ni se mandan con esta sesión: esperan a que vuelva. */
export function misToques(): readonly Toque[] {
  const de = personaActual()?.id
  return leer().filter((t) => t.de === de)
}
/** Lo agrega al final o, si ya estaba, lo cambia en su lugar. */
export function anotarToque(t: Toque) {
  const son = leer()
  guardar(son.some((x) => x.clave === t.clave) ? son.map((x) => (x.clave === t.clave ? t : x)) : [...son, t])
}
export const soltarToque = (clave: string) => guardar(leer().filter((t) => t.clave !== clave))
