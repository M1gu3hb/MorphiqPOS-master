import { aLch, contraste, deLch, SE_LEE, type Hex } from '~/portal/colores'

import type { Material } from './estilos'

// LOS COLORES DE LA TARJETA. El negocio elige dos: el de la tarjeta y el de los sellos. De ahí salen la letra, la letra suave y lo que va
// encima del sello. Cada material tiene luces y sombras, así que la letra se mide contra lo más claro y lo más oscuro que le toca
// debajo. Si no se lee, la tarjeta se aclara o se oscurece lo justo, sin cambiar de tono.

export type ColoresDeCara = Readonly<{
  base: Hex
  /** Lo más claro y lo más oscuro del material. */
  alto: Hex
  bajo: Hex
  /** Todo lo que puede quedar debajo de una letra. */
  fondos: readonly Hex[]
  tinta: Hex
  suave: Hex
  sello: Hex
  sobreSello: Hex
  /** La tarjeta con algo del color de los sellos: lo más que se le puede poner sin que se deje de leer. */
  tenue: Hex
  /** De 0 a 1: qué tan cerrado va el velo debajo de las letras para que se lean sobre cualquier foto, hasta una blanca. */
  velo: number
  /** La letra es clara: el material es oscuro. */
  oscura: boolean
  /** Algo se movió para que se leyera. */
  ajustado: boolean
}>

/** Cuánto sube y baja la luz en cada material. */
const LUZ: Record<Material, readonly [sube: number, baja: number]> = { vidrio: [0.07, 0.05], papel: [0.012, 0.025], metal: [0.085, 0.075], foto: [0.06, 0.03] }
const SE_VE = 3.1
const ajusta = (h: Hex, d: number) => {
  const [l, c, t] = aLch(h)
  return deLch([Math.min(1, Math.max(0, l + d)), c, t])
}
export function mezcla(a: Hex, b: Hex, cuanto: number): Hex {
  const n = (h: Hex, i: number) => parseInt(h.slice(i, i + 2), 16)
  return `#${[1, 3, 5].map((i) => Math.round(n(a, i) * (1 - cuanto) + n(b, i) * cuanto).toString(16).padStart(2, '0')).join('')}`
}
/** Lo mismo, contando desde el color de origen: en hexadecimal un paso chico se perdería y el color no se movería. */
const corrido = (h: Hex, cumple: (x: Hex) => boolean, paso: number) => {
  let x = h
  for (let i = 1; i <= 100 && !cumple(x); i++) x = ajusta(h, i * paso)
  return x
}
const peor = (h: Hex, fondos: readonly Hex[]) => Math.min(...fondos.map((f) => contraste(h, f)))

const ya = new Map<string, ColoresDeCara>()
export function coloresDeCara(material: Material, color: Hex, pedido: Hex): ColoresDeCara {
  const clave = `${material}${color}${pedido}`
  const antes = ya.get(clave)
  if (antes) return antes
  if (ya.size > 400) ya.clear()
  const c = calcula(material, color, pedido)
  ya.set(clave, c)
  return c
}
function calcula(material: Material, color: Hex, pedido: Hex): ColoresDeCara {
  const [sube, baja] = LUZ[material]
  const tono = aLch(color)[2]
  const croma = Math.min(0.03, aLch(color)[1])
  const claras: Hex = deLch([0.985, croma / 2, tono])
  const negras: Hex = deLch([0.19, croma, tono])
  const extremos = (b: Hex) => [ajusta(b, sube), b, ajusta(b, -baja)] as const
  // Clara u oscura: la que se lee con menos cambio. Luego la tarjeta se aparta de ella hasta que alcance.
  const conClaras = peor(claras, extremos(color)) >= peor(negras, extremos(color))
  const tinta = conClaras ? claras : negras
  const base = corrido(color, (x) => peor(tinta, extremos(x)) >= SE_LEE + 0.6, conClaras ? -0.01 : 0.01)
  const [alto, , bajo] = extremos(base)
  const fondos = [alto, base, bajo]
  let suave = tinta
  for (let k = 0.34; k > 0; k -= 0.02) {
    suave = mezcla(tinta, base, k)
    if (peor(suave, fondos) >= SE_LEE) break
    suave = tinta
  }
  // El sello se tiene que ver sobre la tarjeta: se aparta hacia donde ya va.
  const sello = corrido(pedido, (x) => peor(x, fondos) >= SE_VE, conClaras ? 0.01 : -0.01)
  // Entre blanco y negro siempre hay uno que se lee; el negro cálido, si le alcanza.
  const sobreSello = (['#ffffff', '#14100e', '#000000'] as const).find((x) => contraste(x, sello) >= SE_LEE) ?? (contraste('#ffffff', sello) > contraste('#000000', sello) ? '#ffffff' : '#000000')
  let tenue = base
  for (let k = 0.5; k > 0 && tenue === base; k -= 0.05) {
    const x = mezcla(base, sello, k)
    if (peor(tinta, [x]) >= SE_LEE && peor(suave, [x]) >= SE_LEE) tenue = x
  }
  let velo = 0.4
  while (velo < 1 && peor(suave, [mezcla('#ffffff', base, velo), mezcla('#000000', base, velo)]) < SE_LEE) velo = Math.round((velo + 0.02) * 100) / 100
  return { base, alto, bajo, fondos: [...fondos, tenue], tenue, velo, tinta, suave, sello, sobreSello, oscura: conClaras, ajustado: base !== color || sello !== pedido }
}
