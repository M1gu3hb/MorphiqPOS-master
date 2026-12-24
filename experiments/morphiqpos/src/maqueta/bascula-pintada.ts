import type { Empaque } from '~/data/medidas'

// LO QUE SE ESCRIBE EN LA BÁSCULA (P09): su pantalla y la etiqueta de lo que está encima. Sin 3D: la versión ligera usa lo mismo.

export type EnLaBascula = Readonly<{
  /** Con otro, baja lo que está y sube lo nuevo. Con el mismo, sólo cambia lo que dice. */
  id: string
  /** `nota`: un papel de pie, para lo que no se pesa. */
  cosa: Empaque | 'nota'
  color: string
  /** Lo que se asoma de una caja abierta. */
  dentro: 'bolas' | 'botellas'
  /** Qué tan llena se ve, de 0 a 1. */
  lleno: number
  etiqueta: Readonly<{ arriba: string; grande: string; abajo?: string }>
  marca: Readonly<{ valor: number; medida: string }>
  /** Ya queda poco: la pantalla se pone ámbar. */
  poco?: boolean
}>
export const PANTALLA = { ancho: 1024, alto: 288 } as const
export const ETIQUETA = { ancho: 860, alto: 500 } as const
const AMBAR = '#ffb23e'
const SUYOS: Readonly<Record<string, string>> = { jitomate: '#e5482d', arroz: '#f1e2c0', aceite: '#f2b21c', crema: '#fbf5e9', arrachera: '#b5322f', 'queso oaxaca': '#ffe6a1', tortilla: '#efc68a', refresco: '#7c2a1c' }
const OTROS = ['#2f9f94', '#ec5f2a', '#8a2f5a', '#4f63d8', '#7fa34a'] as const
/** El color de lo que se compra. Uno que no se conoce se queda siempre con el mismo. */
export const colorDe = (insumo: string) => SUYOS[insumo.toLowerCase()] ?? OTROS[[...insumo].reduce((n, l) => n + l.charCodeAt(0), 0) % OTROS.length]!

type Lapiz = CanvasRenderingContext2D
/** La letra más grande que quepa. */
function cabe(c: Lapiz, texto: string, ancho: number, talla: number, letra: (t: number) => string) {
  c.font = letra(talla)
  const mide = c.measureText(texto).width
  if (mide > ancho) c.font = letra(Math.floor((talla * ancho) / mide))
}
export function pintaPantalla(c: Lapiz, valor: number, medida: string, poco: boolean) {
  const { ancho, alto } = PANTALLA
  c.fillStyle = '#15111d'
  c.fillRect(0, 0, ancho, alto)
  c.fillStyle = poco ? AMBAR : '#f7f3ff'
  c.textBaseline = 'alphabetic'
  c.textAlign = 'right'
  c.font = '500 104px Geist'
  c.fillText(medida, ancho - 56, 206)
  const suya = c.measureText(medida).width
  cabe(c, Math.round(valor).toLocaleString('es-MX'), ancho - 160 - suya, 218, (t) => `300 ${t}px Geist`)
  c.fillText(Math.round(valor).toLocaleString('es-MX'), ancho - 92 - suya, 208)
}
export function pintaEtiqueta(c: Lapiz, { arriba, grande, abajo }: EnLaBascula['etiqueta'], color: string) {
  const { ancho, alto } = ETIQUETA
  c.fillStyle = '#fffdf8'
  c.fillRect(0, 0, ancho, alto)
  c.fillStyle = color
  c.fillRect(0, 0, ancho, 26)
  c.fillStyle = '#17131f'
  c.textBaseline = 'alphabetic'
  c.textAlign = 'left'
  c.globalAlpha = 0.66
  c.font = '500 62px Geist'
  c.fillText(arriba, 52, 128)
  if (abajo) c.fillText(abajo, 52, alto - 56)
  c.globalAlpha = 1
  // Lo largo se parte en dos, por una palabra.
  const palabras = grande.split(' ')
  c.font = '500 116px Geist'
  if (c.measureText(grande).width <= ancho - 104 || palabras.length === 1) {
    cabe(c, grande, ancho - 104, 132, (t) => `500 ${t}px Geist`)
    c.fillText(grande, 52, abajo ? 294 : 330)
    return
  }
  let corte = 1
  for (let i = 1; i < palabras.length; i++) if (Math.abs(palabras.slice(0, i).join(' ').length - grande.length / 2) < Math.abs(palabras.slice(0, corte).join(' ').length - grande.length / 2)) corte = i
  const dos = [palabras.slice(0, corte).join(' '), palabras.slice(corte).join(' ')]
  const larga = dos[0]!.length > dos[1]!.length ? dos[0]! : dos[1]!
  cabe(c, larga, ancho - 104, 104, (t) => `500 ${t}px Geist`)
  dos.forEach((d, i) => c.fillText(d, 52, (abajo ? 242 : 278) + i * 108))
}
