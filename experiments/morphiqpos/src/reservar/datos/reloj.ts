import { leerJson } from './disco'
import { instanteDe, paredDe } from './fechas'

// EL RELOJ DE LA DEMOSTRACIÓN. El punto de venta de muestra siempre abre a las 19:40; la página de reservaciones tiene que estar en la
// misma noche, o lo que se aparte para hoy no caería en sus mesas. Con el servidor, la hora es la de verdad.

const CLAVE = 'morphiqpos-reservas-reloj'
const ABRE = 19 * 60 + 40
/** Pasado este rato vuelve a ser la hora de abrir. */
const VUELVE = 3 * 3_600_000

type Disco = Pick<Storage, 'getItem' | 'setItem'>
/** Contesta la hora de la muestra, y avisa si acaba de volver a empezar. */
export function relojDeMuestra(d: Disco, real: () => number, zona: string, alVolver: (antes: number) => void = () => {}): () => number {
  return () => {
    const ya = real()
    const g = leerJson(d, CLAVE) as { real?: unknown; marca?: unknown } | null
    const [desde, marca] = [g?.real, g?.marca]
    const sirve = typeof desde === 'number' && typeof marca === 'number' && ya >= desde && ya - desde < VUELVE && paredDe(ya, zona).dia === paredDe(desde, zona).dia
    if (sirve) return marca + ya - desde
    const nueva = instanteDe(paredDe(ya, zona).dia, ABRE, zona)
    try {
      d.setItem(CLAVE, JSON.stringify({ real: ya, marca: nueva }))
    } catch {}
    if (typeof desde === 'number' && typeof marca === 'number') alVolver(marca + VUELVE)
    return nueva
  }
}
