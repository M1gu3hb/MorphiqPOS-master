import type { Pieza } from './cajas-sitios'

// TEÑIR UNA CAJA. En la versión ligera cada caja está fotografiada una vez, en gris: aquí se le pone su color con la misma
// cuenta que hace el 3D (la luz por el color, y el mismo revelado), así las dos versiones se ven del mismo tono.

export const GRIS = '#959595'
const FINO = 4095

const aLuz = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const aPantalla = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
/** Se calculan una vez: por punto sólo se consultan. */
const LUZ = Float32Array.from({ length: 256 }, (_, i) => aLuz(i / 255))
const PANTALLA = Uint8ClampedArray.from({ length: FINO + 1 }, (_, i) => Math.round(aPantalla(i / FINO) * 255))
const deHex = (hex: string) => [1, 3, 5].map((i) => LUZ[parseInt(hex.slice(i, i + 2), 16)]!) as [number, number, number]
const LUZ_DEL_GRIS = deHex(GRIS)[0]

// El revelado neutro de three.js (Khronos PBR Neutral): lo muy claro se va al blanco sin quemarse.
const TECHO = 0.8 - 0.04
const APAGA = 0.15
function revela(rgb: [number, number, number]) {
  const menor = Math.min(...rgb)
  const baja = menor < 0.08 ? menor - 6.25 * menor * menor : 0.04
  const [r, g, b] = [rgb[0] - baja, rgb[1] - baja, rgb[2] - baja]
  const pico = Math.max(r, g, b)
  if (pico < TECHO) return void ([rgb[0], rgb[1], rgb[2]] = [r, g, b])
  const d = 1 - TECHO
  const nuevo = 1 - (d * d) / (pico + d - TECHO)
  const mezcla = 1 - 1 / (APAGA * (pico - nuevo) + 1)
  const k = nuevo / pico
  ;[rgb[0], rgb[1], rgb[2]] = [r * k, g * k, b * k].map((v) => v + (nuevo - v) * mezcla) as [number, number, number]
}

const lienzoDe = (w: number, h: number) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })
  if (!c) throw new Error('Sin lienzo para teñir')
  return c
}

const hechas = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement>>()

/** La caja de ese color, con sus detalles puestos. Se tiñe una sola vez. */
export function tine(hoja: HTMLImageElement, traje: Pieza, detalle: Pieza, color: string): HTMLCanvasElement {
  const suyas = hechas.get(hoja) ?? new Map<string, HTMLCanvasElement>()
  hechas.set(hoja, suyas)
  const clave = `${traje[0]},${traje[1]} ${color}`
  const ya = suyas.get(clave)
  if (ya) return ya
  const [sx, sy, w, h, x, y] = traje
  const c = lienzoDe(w, h)
  c.drawImage(hoja, sx, sy, w, h, 0, 0, w, h)
  const imagen = c.getImageData(0, 0, w, h)
  const d = imagen.data
  const tono = deHex(color).map((v) => v / LUZ_DEL_GRIS)
  const punto: [number, number, number] = [0, 0, 0]
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    for (let q = 0; q < 3; q++) punto[q] = LUZ[d[i + q]!]! * tono[q]!
    revela(punto)
    for (let q = 0; q < 3; q++) d[i + q] = PANTALLA[Math.min(FINO, Math.max(0, Math.round(punto[q]! * FINO)))]!
  }
  c.putImageData(imagen, 0, 0)
  c.globalCompositeOperation = 'lighter'
  const [ax, ay, aw, ah, dx, dy] = detalle
  c.drawImage(hoja, ax, ay, aw, ah, dx - x, dy - y, aw, ah)
  suyas.set(clave, c.canvas)
  return c.canvas
}
