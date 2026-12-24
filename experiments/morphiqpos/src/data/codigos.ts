import { encode } from 'uqr'

import { colorQueSeLee } from '~/data/color-codigo'
import { direccionDeLlave } from '~/data/llaves'

// LOS CÓDIGOS DE LAS MESAS (P28): cómo se pinta cada uno y cómo se acomodan en la hoja. El acrílico, la muestra, el papel y
// la prueba de lectura usan el mismo dibujo.

/** Lo impreso de una mesa: qué llave lleva y con qué nombre salió. `impreso` vacío: nunca se ha impreso. */
export type CodigoMesa = { n: number; llave: string; impreso?: { nombre: string; llave: string } }

export type Punto = 'cuadro' | 'redondo'
export type DisenoCodigo = {
  color: string
  punto: Punto
  logo: boolean
  /** Qué más va impreso. */
  negocio: boolean
  escanea: boolean
  /** Lo que mide el código, en centímetros. */
  mide: Medida
}
export const MEDIDAS = [4, 6, 8, 10] as const
export type Medida = (typeof MEDIDAS)[number]
export const DISENO_CODIGO: DisenoCodigo = { color: '#15141d', punto: 'cuadro', logo: false, negocio: true, escanea: true, mide: 6 }

/** Con el logo encima, el código lleva más repuesto para que se siga leyendo. */
export const cuadrosDe = (llave: string, logo: boolean) => encode(direccionDeLlave(llave), { ecc: logo ? 'Q' : 'M', border: 0 }).data

const LETRA = "'Geist', 'Segoe UI', sans-serif"
export type Rotulo = { mesa: string; negocio: string; inicial?: string; /** Lo que promete: sólo dice «pide» si de verdad se puede. */ invita: string }
export const invitacion = (pide: boolean) => (pide ? 'Escanea y pide desde tu lugar' : 'Escanea y ve la carta')

/** El código solo, dentro de un cuadro de `lado` px. Lo usan el acrílico, la hoja y la prueba de lectura: es uno solo. */
export function pintaCodigo(c: CanvasRenderingContext2D, x: number, y: number, lado: number, llave: string, d: DisenoCodigo, inicial?: string) {
  const q = cuadrosDe(llave, d.logo)
  const n = q.length
  const m = lado / n
  const ojo = (i: number, j: number) => (i < 7 && j < 7) || (i >= n - 7 && j < 7) || (i < 7 && j >= n - 7)
  const hueco = d.logo ? Math.ceil(n * 0.24) : 0
  const libre = (i: number, j: number) => hueco > 0 && Math.abs(i - (n - 1) / 2) < hueco / 2 && Math.abs(j - (n - 1) / 2) < hueco / 2
  const hay = (i: number, j: number) => i >= 0 && j >= 0 && i < n && j < n && !!q[j]![i] && !ojo(i, j) && !libre(i, j)
  c.fillStyle = colorQueSeLee(d.color)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (!hay(i, j)) continue
      if (d.punto === 'redondo') {
        // Unidos, y redonda sólo la esquina que da al aire: con puntos sueltos hay cámaras que no lo leen.
        const [a, b, e, o] = [hay(i, j - 1), hay(i + 1, j), hay(i, j + 1), hay(i - 1, j)]
        const r = m * 0.5
        c.beginPath()
        c.roundRect(x + i * m - (o ? 0.3 : 0), y + j * m - (a ? 0.3 : 0), m + (o ? 0.3 : 0) + (b ? 0.3 : 0), m + (a ? 0.3 : 0) + (e ? 0.3 : 0), [a || o ? 0 : r, a || b ? 0 : r, e || b ? 0 : r, e || o ? 0 : r])
        c.fill()
      } else c.fillRect(x + i * m - 0.3, y + j * m - 0.3, m + 0.6, m + 0.6)
    }
  const r = d.punto === 'redondo' ? 2.2 : 0
  for (const [i, j] of [[0, 0], [n - 7, 0], [0, n - 7]] as const) {
    const [ox, oy] = [x + i * m, y + j * m]
    c.beginPath()
    c.roundRect(ox, oy, 7 * m, 7 * m, r * m)
    c.roundRect(ox + m, oy + m, 5 * m, 5 * m, Math.max(0, r - 1) * m)
    c.fill('evenodd')
    c.beginPath()
    c.roundRect(ox + 2 * m, oy + 2 * m, 3 * m, 3 * m, r * 0.5 * m)
    c.fill()
  }
  if (d.logo && inicial) {
    const t = (hueco - 1) * m
    c.beginPath()
    c.arc(x + lado / 2, y + lado / 2, t / 2, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.font = `500 ${t * 0.58}px ${LETRA}`
    c.fillText(inicial, x + lado / 2, y + lado / 2 + t * 0.205)
  }
}

/** La cara del acrílico: nombre, código y mesa. Mide 100 × 141 (la proporción de una hoja), en la escala que toque. */
export function pintaCara(c: CanvasRenderingContext2D, w: number, h: number, llave: string, d: DisenoCodigo, { mesa, negocio, inicial, invita }: Rotulo) {
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, w, h)
  const u = w / 100
  c.textAlign = 'center'
  c.fillStyle = '#15141d'
  if (d.negocio) {
    c.font = `500 ${7.4 * u}px ${LETRA}`
    c.fillText(negocio, w / 2, 14.5 * u, w - 16 * u)
  }
  pintaCodigo(c, 12 * u, (d.negocio ? 22 : 14) * u, 76 * u, llave, d, inicial)
  c.fillStyle = '#15141d'
  c.textAlign = 'center'
  const corto = mesa.length <= 8
  c.font = `300 ${(corto ? 20 : 12) * u}px ${LETRA}`
  c.letterSpacing = `${-0.9 * u}px`
  c.fillText(mesa, w / 2, (d.escanea ? 120 : 125) * u, w - 14 * u)
  c.letterSpacing = '0px'
  if (d.escanea) {
    c.font = `400 ${5.6 * u}px ${LETRA}`
    c.fillStyle = '#5b5866'
    c.fillText(invita, w / 2, 132 * u, w - 12 * u)
  }
}

/** Lo lee de verdad, con el mismo lector del punto de venta. Devuelve si abrió la mesa que debía. */
export async function seLee(llave: string, d: DisenoCodigo, inicial?: string): Promise<boolean> {
  const { default: jsQR } = await import('jsqr')
  const lado = 240
  const l = document.createElement('canvas')
  l.width = l.height = lado + 48
  const c = l.getContext('2d', { willReadFrequently: true })!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, l.width, l.height)
  pintaCodigo(c, 24, 24, lado, llave, d, inicial)
  const i = c.getImageData(0, 0, l.width, l.height)
  return jsQR(i.data, i.width, i.height)?.data === direccionDeLlave(llave)
}

// ─── La hoja que sale de la impresora ───────────────────────────────────────

/** Tamaño carta, en centímetros, y lo que casi ninguna impresora alcanza a pintar en la orilla. */
const CARTA = { corto: 21.6, largo: 27.9, orilla: 0.5 }
/** Lo que mide cada tarjeta: el código es 76 de cada 100 de su ancho (`pintaCara`). */
const tarjeta = (mide: Medida) => ({ w: mide / 0.76, h: (mide / 0.76) * 1.41 })
function acomodo(mide: Medida) {
  const { w, h } = tarjeta(mide)
  const cabe = (a: number, b: number) => [Math.floor((a - 2 * CARTA.orilla) / w), Math.floor((b - 2 * CARTA.orilla) / h)] as const
  const parada = cabe(CARTA.corto, CARTA.largo)
  const acostada = cabe(CARTA.largo, CARTA.corto)
  const gira = acostada[0] * acostada[1] > parada[0] * parada[1]
  const [columnas, filas] = gira ? acostada : parada
  return { gira, columnas, filas, ancho: gira ? CARTA.largo : CARTA.corto, alto: gira ? CARTA.corto : CARTA.largo }
}
export const vaAcostada = (mide: Medida) => acomodo(mide).gira
export const porHoja = (mide: Medida) => {
  const { columnas, filas } = acomodo(mide)
  return columnas * filas
}
export const hojasPara = (cuantos: number, mide: Medida) => Math.ceil(cuantos / porHoja(mide))

/** Una hoja lista para imprimir y recortar: las tarjetas pegadas y, en la orilla, las rayitas por donde va el corte. */
export function pintaHoja(l: HTMLCanvasElement, pxPorCm: number, codigos: readonly { llave: string; rotulo: Rotulo }[], d: DisenoCodigo) {
  const { columnas, filas, ancho, alto } = acomodo(d.mide)
  const { w, h } = tarjeta(d.mide)
  const k = pxPorCm
  l.width = Math.round(ancho * k)
  l.height = Math.round(alto * k)
  const c = l.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, l.width, l.height)
  const [x0, y0] = [(ancho - columnas * w) / 2, (alto - filas * h) / 2]
  codigos.slice(0, columnas * filas).forEach(({ llave, rotulo }, i) => {
    c.save()
    c.translate((x0 + (i % columnas) * w) * k, (y0 + Math.floor(i / columnas) * h) * k)
    pintaCara(c, w * k, h * k, llave, d, rotulo)
    c.restore()
  })
  c.strokeStyle = '#9a98a4'
  c.lineWidth = Math.max(1, 0.02 * k)
  c.beginPath()
  const raya = 0.4
  for (let i = 0; i <= columnas; i++) for (const y of [y0 - raya, y0 + filas * h]) (c.moveTo((x0 + i * w) * k, y * k), c.lineTo((x0 + i * w) * k, (y + raya) * k))
  for (let j = 0; j <= filas; j++) for (const x of [x0 - raya, x0 + columnas * w]) (c.moveTo(x * k, (y0 + j * h) * k), c.lineTo((x + raya) * k, (y0 + j * h) * k))
  c.stroke()
}
