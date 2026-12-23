// El IVA. De fábrica va apagado: en un restaurante lo normal es cobrar lo que dice la carta y no hablar de él. Apagado no se
// ve en ninguna pantalla ni en ningún papel. Encendido sólo se desglosa, así que el total es el mismo.

/** Como lo guarda el servidor. */
export type Iva = Readonly<{
  /** 1600 es 16 %. 0: apagado. */
  puntosBase: number
  /** El precio de la carta ya lo trae. */
  incluido: boolean
}>
export const SIN_IVA: Iva = { puntosBase: 0, incluido: true }

let vivo = SIN_IVA
/** El del negocio: con él se abren las cuentas. El de cada una lo dice `ivaDe` (site/sesion.ts). */
export const iva = () => vivo
export const ponerIva = (i: Iva) => {
  vivo = i
}

export type Desglose = Readonly<{ subtotal: number; iva: number; ivaPuntos: number }>

/** Lo que va dentro de un total: cuánto es de la carta y cuánto de IVA. Apagado, nada que decir. */
export function desgloseDe(total: number, { puntosBase }: Iva): Desglose | null {
  if (!puntosBase) return null
  const subtotal = Math.round((total / (1 + puntosBase / 10_000)) * 100) / 100
  return { subtotal, iva: Math.round((total - subtotal) * 100) / 100, ivaPuntos: puntosBase }
}
/** Sin saber de cuánto fue, sólo «IVA». */
export const nombreDelIva = (puntosBase?: number) => (puntosBase ? `IVA ${puntosBase / 100}\u00a0%` : 'IVA')
/** «Precio», y si el IVA está encendido, si ya lo trae. */
export const nombreDelPrecio = () => (!vivo.puntosBase ? 'Precio' : vivo.incluido ? 'Precio, con IVA' : 'Precio, sin IVA')
