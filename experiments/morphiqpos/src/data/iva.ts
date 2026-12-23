// El IVA. De fábrica va apagado: en un restaurante lo normal es cobrar lo que dice la carta y no hablar de él. Apagado no se
// ve en ninguna pantalla ni en ningún papel. Encendido, la carta ya lo trae y sólo se desglosa, o se suma aparte. El del
// negocio está en site/venta-guardada.ts; el de cada cuenta lo dice `ivaDe` (site/sesion.ts).

/** Como lo guarda el servidor. */
export type Iva = Readonly<{
  /** 1600 es 16 %. 0: apagado. */
  puntosBase: number
  /** El precio de la carta ya lo trae. */
  incluido: boolean
}>
export const SIN_IVA: Iva = { puntosBase: 0, incluido: true }

const centavos = (x: number) => Math.round(x * 100) / 100

/** Lo que se cobra por un consumo a precio de carta. */
export const conIva = (consumo: number, { puntosBase, incluido }: Iva) => (incluido ? consumo : centavos(consumo + Math.round((Math.round(consumo * 100) * puntosBase) / 10_000) / 100))

export type Desglose = Readonly<{ subtotal: number; iva: number; ivaPuntos: number }>

/** Lo que va dentro de un total: cuánto es de la carta y cuánto de IVA. Apagado, nada que decir. */
export function desgloseDe(total: number, { puntosBase }: Iva): Desglose | null {
  if (!puntosBase) return null
  const subtotal = centavos(total / (1 + puntosBase / 10_000))
  return { subtotal, iva: centavos(total - subtotal), ivaPuntos: puntosBase }
}
/** Sin saber de cuánto fue, sólo «IVA». */
export const nombreDelIva = (puntosBase?: number) => (puntosBase ? `IVA ${puntosBase / 100}\u00a0%` : 'IVA')
/** «Precio», y si el IVA está encendido, si ya lo trae. */
export const nombreDelPrecio = ({ puntosBase, incluido }: Iva) => (!puntosBase ? 'Precio' : incluido ? 'Precio, con IVA' : 'Precio, sin IVA')
