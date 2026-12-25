// DE UNA FOTO SALE SU COLOR. Se corre UNA vez por foto, al subirla, en el navegador: la foto en dos tamaños y su «mancha»,
// la misma foto muy desenfocada, de 96 × 72 puntos y de 1 a 5 KB. La mancha se guarda como imagen: nada se desenfoca en vivo.
// La mancha tiene la claridad acotada: de día siempre clara, de noche siempre honda. Por eso el texto, que siempre va
// sobre la mancha y nunca sobre la foto nítida, se lee igual con una foto blanca, negra, chillona o llena de detalle.
// Colores en OKLab: la claridad de ahí es la que ve el ojo.

export type Tema = 'dia' | 'noche'
type Terna = [number, number, number]

/** Entre qué claridades vive la mancha. Con estos topes, la tinta de cada tema pasa de 4.5 a 1. */
export const CLARIDAD: Record<Tema, readonly [number, number]> = { dia: [0.84, 0.955], noche: [0.26, 0.385] }
/** Cuánto color guarda de la foto: por cuánto se multiplica y hasta dónde llega. */
export const COLOR: Record<Tema, readonly [number, number]> = { dia: [1.1, 0.085], noche: [0.85, 0.075] }
const ANCHO = 96
const ALTO = 72
const ORILLA = 40
const BORROSO = 11

const aLineal = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
const aPantalla = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
const entre01 = (v: number) => Math.min(1, Math.max(0, v))

function aLab(R: number, G: number, B: number): Terna {
  const r = aLineal(R), g = aLineal(G), b = aLineal(B)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

function aRgb(L: number, a: number, b: number): Terna {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}

/** El color más vivo de esa claridad que la pantalla sí puede dar. */
function enPantalla(L: number, a: number, b: number): Terna {
  for (let k = 1; k >= 0; k -= 0.04) {
    const c = aRgb(L, a * k, b * k)
    if (c.every((v) => v > -0.001 && v < 1.001)) return c.map((v) => aPantalla(entre01(v))) as Terna
  }
  return aRgb(L, 0, 0).map((v) => aPantalla(entre01(v))) as Terna
}

function lienzo(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** La foto recortada para llenar w × h. `centro` (0 a 1) dice qué parte no se puede perder; de fábrica, el medio. */
export function recorta(foto: HTMLImageElement, w: number, h: number, centro: readonly [number, number] = [0.5, 0.5]) {
  const c = lienzo(w, h)
  const x = c.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  const e = Math.max(w / foto.width, h / foto.height)
  x.drawImage(foto, (w - foto.width * e) * centro[0], (h - foto.height * e) * centro[1], foto.width * e, foto.height * e)
  return c
}

/** Las dos manchas de una foto, la de día y la de noche. Guárdalas con `toDataURL('image/webp', 1)`: con menos se rayan. */
export function manchas(foto: HTMLImageElement, centro?: readonly [number, number]): Record<Tema, HTMLCanvasElement> {
  const chica = recorta(foto, ANCHO, ALTO, centro)
  // La orilla se extiende antes de desenfocar, para que no se oscurezca.
  const grande = lienzo(ANCHO + ORILLA * 2, ALTO + ORILLA * 2)
  const g = grande.getContext('2d')!
  g.drawImage(chica, 0, 0, ANCHO, ALTO, 0, 0, grande.width, grande.height)
  g.drawImage(chica, ORILLA, ORILLA)
  const x = lienzo(ANCHO, ALTO).getContext('2d', { willReadFrequently: true })!
  x.filter = `blur(${BORROSO}px) saturate(1.25)`
  x.drawImage(grande, -ORILLA, -ORILLA)
  const puntos = x.getImageData(0, 0, ANCHO, ALTO).data
  const lab: Terna[] = []
  for (let i = 0; i < puntos.length; i += 4) lab.push(aLab(puntos[i]!, puntos[i + 1]!, puntos[i + 2]!))
  const claros = lab.map(([L]) => L)
  const min = Math.min(...claros)
  const max = Math.max(...claros)
  const medio = (min + max) / 2
  const amplio = Math.max(max - min, 0.18)

  const pinta = (tema: Tema) => {
    const [hondo, claro] = CLARIDAD[tema]
    const [por, tope] = COLOR[tema]
    const datos = x.createImageData(ANCHO, ALTO)
    lab.forEach(([L, a, b], i) => {
      const u = entre01((L - medio) / amplio + 0.5 + (medio - 0.5) * 0.7)
      const croma = Math.hypot(a, b)
      const k = croma ? Math.min(croma * por, tope) / croma : 0
      datos.data.set([...enPantalla(hondo + (claro - hondo) * u, a * k, b * k), 255], i * 4)
    })
    const c = lienzo(ANCHO, ALTO)
    c.getContext('2d')!.putImageData(datos, 0, 0)
    return c
  }
  return { dia: pinta('dia'), noche: pinta('noche') }
}
