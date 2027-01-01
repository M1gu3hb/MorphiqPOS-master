// DÓNDE SE PONE LA SEÑAL para no tapar nada que se toque: se recorre la parte de la pantalla que se le da y se queda donde menos estorba.
// Un botón pesa más que cualquier letra, los de la muestra menos que los de la pantalla, y entre dos lugares libres gana el más cercano a donde se quería.

export type Caja = Readonly<{ x: number; y: number; ancho: number; alto: number }>
type Pide = Readonly<{
  ancho: number
  alto: number
  /** Dentro de qué se puede mover. */
  region: Caja
  /** A dónde se quiere, por su centro. */
  hacia: Readonly<{ x: number; y: number }>
  controles: readonly Caja[]
  /** Lo que se toca dentro de la muestra: estorba menos, porque es la muestra. */
  deLaMuestra?: readonly Caja[]
  textos?: readonly Caja[]
}>

/** De cuánto en cuánto se prueba (px). */
const PASO = 6
/** El aire que se le deja alrededor a lo que se toca (px). */
const AIRE = 4
/** Lo que pesa tapar cada píxel de un control, de uno de la muestra y de una letra, y alejarse. */
const PESA = { control: 1000, muestra: 12, texto: 1, lejos: 2 } as const

const cruce = (a: Caja, b: Caja, aire = 0) => Math.max(0, Math.min(a.x + a.ancho, b.x + b.ancho + aire) - Math.max(a.x, b.x - aire)) * Math.max(0, Math.min(a.y + a.alto, b.y + b.alto + aire) - Math.max(a.y, b.y - aire))
/** Cuánto de lo que se toca queda debajo (px²). */
export const tapa = (suya: Caja, controles: readonly Caja[]) => controles.reduce((s, c) => s + cruce(suya, c), 0)

const pasos = (desde: number, hasta: number) => (hasta <= desde ? [(desde + hasta) / 2] : [...Array.from({ length: Math.ceil((hasta - desde) / PASO) }, (_, i) => desde + i * PASO), hasta])

export function dondeCabe({ ancho, alto, region: r, hacia, controles, deLaMuestra = [], textos = [] }: Pide): Readonly<{ x: number; y: number }> {
  let mejor = { x: r.x, y: r.y }
  let menos = Infinity
  for (const y of pasos(r.y, r.y + r.alto - alto))
    for (const x of pasos(r.x, r.x + r.ancho - ancho)) {
      const suya = { x, y, ancho, alto }
      const lejos = Math.hypot(x + ancho / 2 - hacia.x, y + alto / 2 - hacia.y)
      let pesa = lejos * PESA.lejos
      for (const c of controles) pesa += cruce(suya, c, AIRE) * PESA.control
      if (pesa >= menos) continue
      for (const c of deLaMuestra) pesa += cruce(suya, c) * PESA.muestra
      for (const c of textos) pesa += cruce(suya, c) * PESA.texto
      if (pesa < menos) [menos, mejor] = [pesa, { x, y }]
    }
  return { x: Math.round(mejor.x), y: Math.round(mejor.y) }
}
