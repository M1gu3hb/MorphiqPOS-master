import type { Como } from '~/data/estaciones'

// LA COMANDA DE PAPEL, pintada en un lienzo: la misma para el 3D y para la versión ligera. Arriba su reloj de puntos,
// como en Cocina; con el tiempo el papel se tuesta.

export const COMANDA = { ancho: 640, alto: 880 } as const
export type Escrita = {
  mesa: number
  reloj: string
  como: Como
  lineas: readonly { texto: string; marca?: boolean }[]
}
type Lienzo = CanvasRenderingContext2D
const TINTA = '#17171c'
const COLOR: Record<Como, string> = { bien: '#0b8a5f', apurar: '#ffb23e', tarde: '#d92f45' }
const DIENTE = 20
const RELOJ = 172
const RENGLON = 98
/** Cinco por siete puntos, como el visor de Cocina. */
const PUNTOS: Readonly<Record<string, readonly string[]>> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
}

function matriz(c: Lienzo, texto: string, x: number, y: number, paso: number, color: string) {
  c.fillStyle = color
  let en = x
  for (const letra of texto) {
    const g = PUNTOS[letra]
    if (!g) continue
    g.forEach((fila, f) => {
      for (let k = 0; k < fila.length; k++) {
        c.globalAlpha = fila[k] === '1' ? 1 : 0.14
        c.beginPath()
        c.arc(en + k * paso, y + f * paso, paso * 0.39, 0, 7)
        c.fill()
      }
    })
    en += (g[0]!.length + 1) * paso
  }
  c.globalAlpha = 1
}

const mezcla = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => Math.round(v + ((b[i] ?? v) - v) * t))
const rgb = (c: readonly number[]) => `rgb(${c.join(' ')})`

/** Hasta dónde llega el papel: lo que pidieron y nada más. */
export const largoDe = (e: Escrita) => Math.min(COMANDA.alto - 8, RELOJ + 58 + Math.max(1, e.lineas.length) * RENGLON + 34)

/** `edad`: 0 recién llegada, 1 hay que apurarla, 2 atrasada, 3 muy atrasada. */
export function pintaComanda(c: Lienzo, e: Escrita, edad: number) {
  const { ancho, alto } = COMANDA
  const largo = largoDe(e)
  c.clearRect(0, 0, ancho, alto)
  const papel = edad <= 1 ? mezcla([255, 255, 255], [255, 248, 230], edad) : mezcla([255, 248, 230], [238, 203, 156], (edad - 1) / 2)
  c.save()
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(ancho, 0)
  c.lineTo(ancho, largo - DIENTE)
  const dientes = 18
  for (let i = dientes; i > 0; i--) {
    const x = (i / dientes) * ancho
    c.lineTo(x - ancho / dientes / 2, largo)
    c.lineTo(x - ancho / dientes, largo - DIENTE)
  }
  c.closePath()
  c.fillStyle = rgb(papel)
  c.fill()
  c.clip()
  if (edad > 1) {
    // Las orillas de abajo, tostadas.
    const d = c.createLinearGradient(0, largo, 0, largo * 0.5)
    d.addColorStop(0, `rgba(120,60,20,${0.4 * (edad - 1)})`)
    d.addColorStop(0.4, `rgba(170,96,40,${0.16 * (edad - 1)})`)
    d.addColorStop(1, 'rgba(190,120,58,0)')
    c.fillStyle = d
    c.fillRect(0, 0, ancho, alto)
  }
  const tarde = e.como === 'tarde'
  const apurar = e.como === 'apurar'
  if (tarde || apurar) {
    c.fillStyle = COLOR[e.como]
    c.fillRect(0, 0, ancho, RELOJ)
  }
  const largoDelReloj = e.reloj.length > 4
  matriz(c, e.reloj, 44, largoDelReloj ? 50 : 44, largoDelReloj ? 12.4 : 15.4, tarde ? '#ffffff' : apurar ? '#3a2300' : COLOR.bien)
  c.fillStyle = tarde ? '#ffffff' : TINTA
  c.textBaseline = 'alphabetic'
  c.textAlign = 'right'
  c.font = `${tarde ? 600 : 500} 54px Geist`
  c.fillText(`Mesa ${e.mesa}`, ancho - 36, 108)
  c.textAlign = 'left'
  if (!tarde && !apurar) {
    c.fillStyle = '#17171c33'
    for (let x = 40; x < ancho - 40; x += 18) c.fillRect(x, RELOJ - 2, 10, 4)
  }
  let y = RELOJ + 96
  for (const l of e.lineas) {
    if (l.marca) {
      c.fillStyle = '#ffe04a'
      c.beginPath()
      c.roundRect(20, y - 64, ancho - 40, 86, 14)
      c.fill()
    }
    c.fillStyle = TINTA
    c.font = `${l.marca ? 600 : 500} 63px Geist`
    let texto = l.texto
    while (c.measureText(texto).width > ancho - 76 && texto.length > 4) texto = `${texto.slice(0, -2).trimEnd()}…`
    c.fillText(texto, 38, y)
    y += RENGLON
  }
  c.restore()
}

export const letrasListas = () => Promise.all(['500 40px Geist', '600 40px Geist', '400 40px Geist'].map((f) => document.fonts.load(f)))
/** Si ese color pide letra blanca u oscura. */
export function letraSobre(color: string) {
  const n = parseInt(color.slice(1), 16)
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255]
  return 0.299 * r! + 0.587 * g! + 0.114 * b! > 165 ? '#2a1c05' : '#ffffff'
}
/** El frente del carril: sólo su nombre; el color lo pone la tela. */
export function pintaFrente(c: Lienzo, w: number, h: number, nombre: string, color: string) {
  c.clearRect(0, 0, w, h)
  c.fillStyle = letraSobre(color)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let talla = h * 0.56
  c.font = `500 ${talla}px Geist`
  const cabe = w * 0.9
  const mide = c.measureText(nombre).width
  if (mide > cabe) talla = Math.max(h * 0.34, (talla * cabe) / mide)
  c.font = `500 ${talla}px Geist`
  let texto = nombre
  while (c.measureText(texto).width > cabe && texto.length > 4) texto = `${texto.slice(0, -2).trimEnd()}…`
  c.fillText(texto, w / 2, h * 0.54)
}
