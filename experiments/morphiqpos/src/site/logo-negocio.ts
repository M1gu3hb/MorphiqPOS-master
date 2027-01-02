import { otroTamano, PIEZAS } from '@morphiqpos/domain/imagenes'

import type { FondoLogo, LogoNegocio } from '~/data/negocio'

import { ligeras } from './ligera'

// EL LOGO DEL NEGOCIO: de la imagen que sube la dueña salen los tres que se usan. Sobre claro y sobre oscuro van sus
// colores, y sólo se aclara u oscurece lo que ahí no se vería; en una tinta, para el ticket, va en negro puro. Todo pasa
// en el aparato: si el servidor guarda imágenes, de aquí salen ya los tres (datos/logo-del-motor.ts).

/** Lo que se acepta. Un SVG se dibuja como imagen: así no corre nada de lo que traiga dentro. */
const TIPOS = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
export const ACEPTA = TIPOS.join(',')
const MEGA = 1024 * 1024
const PESO_MAXIMO = 5 * MEGA
/** Lo más grande que se guarda, en px: de sobra para el letrero y para un ticket de 80 mm. */
const LADO = 720
const ALTO = 420
/** De un SVG sin medidas se dibuja de este ancho. */
const SIN_MEDIDAS = 720

export type FalloLogo = 'tipo' | 'otra' | 'peso' | 'abrir' | 'vacio'
export class LogoNoSirve extends Error {
  /** `megas`: lo que pesa, si fue por eso. */
  constructor(
    readonly por: FalloLogo,
    readonly megas = 0,
  ) {
    super(por)
  }
}

/** Una imagen en puntos: rojo, verde, azul y qué tanto tapa, de 0 a 255. */
export type Puntos = { ancho: number; alto: number; px: Uint8ClampedArray }

const lineal = (v: number) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const LINEAL = Float64Array.from({ length: 256 }, (_, i) => lineal(i))
const luz = (r: number, g: number, b: number) => 0.2126 * LINEAL[r]! + 0.7152 * LINEAL[g]! + 0.0722 * LINEAL[b]!
const contraste = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
/** Por debajo de esto un punto ya no se distingue de su fondo. */
const SE_VE = 1.55

/** Lo que falta de fondo liso alrededor: de una esquina a otra es el mismo color. */
const PARECIDO = 26
/** Qué parte de los puntos tiene que estar tapada para saber que la imagen no trae transparencia. */
const OPACA = 0.995

const cuenta = (p: Puntos, si: (i: number) => boolean) => {
  let n = 0
  for (let i = 0; i < p.px.length; i += 4) if (si(i)) n++
  return n
}

/**
 * Le quita el fondo liso (el blanco de un JPG): desde las orillas hacia adentro, para no agujerear lo blanco del dibujo.
 * Si las esquinas no son del mismo color, es una foto o un sello completo y se deja como viene.
 */
export function sinFondo(p: Puntos): Puntos {
  const { ancho: w, alto: h, px } = p
  if (cuenta(p, (i) => px[i + 3]! > 250) < w * h * OPACA) return p
  const esquina = [0, w - 1, (h - 1) * w, h * w - 1].map((n) => n * 4)
  const [a] = esquina as [number]
  const lejos = (i: number) => Math.max(Math.abs(px[i]! - px[a]!), Math.abs(px[i + 1]! - px[a + 1]!), Math.abs(px[i + 2]! - px[a + 2]!))
  if (esquina.some((i) => lejos(i) > PARECIDO)) return p
  const sale = new Uint8ClampedArray(px)
  const visto = new Uint8Array(w * h)
  const cola: number[] = []
  const entra = (n: number) => {
    if (visto[n]) return
    visto[n] = 1
    const d = lejos(n * 4)
    // La orilla del dibujo viene mezclada con el fondo: se le deja sólo la parte que es suya.
    if (d > PARECIDO * 3) return
    sale[n * 4 + 3] = d <= PARECIDO ? 0 : Math.round(((d - PARECIDO) / (PARECIDO * 2)) * 255)
    if (d <= PARECIDO) cola.push(n)
  }
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) entra(y * w + x)
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) entra(y * w + x)
  for (let q = cola.pop(); q !== undefined; q = cola.pop()) {
    const x = q % w
    if (x > 0) entra(q - 1)
    if (x < w - 1) entra(q + 1)
    if (q >= w) entra(q - w)
    if (q < w * (h - 1)) entra(q + w)
  }
  return { ancho: w, alto: h, px: sale }
}

/** Le quita el aire de alrededor: el logo se acomoda por su dibujo, no por el margen del archivo. */
export function recorta(p: Puntos): Puntos | null {
  const { ancho: w, alto: h, px } = p
  let [x0, y0, x1, y1] = [w, h, -1, -1]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (px[(y * w + x) * 4 + 3]! > 12) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  if (x1 < x0) return null
  const ancho = x1 - x0 + 1
  const alto = y1 - y0 + 1
  const sale = new Uint8ClampedArray(ancho * alto * 4)
  for (let y = 0; y < alto; y++) sale.set(px.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x0 + ancho) * 4), y * ancho * 4)
  return { ancho, alto, px: sale }
}

/** Un sello o una foto: llena su recuadro casi entero. Ahí los colores no se tocan. */
const esSello = (p: Puntos) => cuenta(p, (i) => p.px[i + 3]! > 200) > p.ancho * p.alto * 0.93

/** Lo que se perdería en el fondo: se parece a él y lo toca. Lo encerrado (el centro blanco de un aro rojo) no se pierde. */
function sePierde({ ancho: w, alto: h, px }: Puntos, luzFondo: number): Uint8Array {
  const n = w * h
  const parecido = (j: number) => contraste(luz(px[j * 4]!, px[j * 4 + 1]!, px[j * 4 + 2]!), luzFondo) < SE_VE
  const pierde = new Uint8Array(n)
  const visto = new Uint8Array(n)
  const cola: number[] = []
  const entra = (j: number) => {
    if (visto[j]) return
    visto[j] = 1
    const tapa = px[j * 4 + 3]! > 0
    if (tapa && !parecido(j)) return
    if (tapa) pierde[j] = 1
    cola.push(j)
  }
  // Se entra por todo lo que es fondo: las orillas y lo transparente de adentro.
  for (let j = 0; j < n; j++) {
    const x = j % w
    if (!px[j * 4 + 3] || x === 0 || x === w - 1 || j < w || j >= n - w) entra(j)
  }
  for (let q = cola.pop(); q !== undefined; q = cola.pop()) {
    const x = q % w
    if (x > 0) entra(q - 1)
    if (x < w - 1) entra(q + 1)
    if (q >= w) entra(q - w)
    if (q < n - w) entra(q + w)
  }
  return pierde
}

/**
 * Los mismos colores, para verse sobre ese fondo: lo que se confundiría con él se aclara o se oscurece, sin cambiar de
 * color. Letras negras quedan blancas en el letrero; el amarillo se queda amarillo.
 */
export function paraFondo(p: Puntos, fondo: 'claro' | 'oscuro', luzFondo: number): Puntos {
  if (esSello(p)) return p
  const pierde = sePierde(p, luzFondo)
  const sale = new Uint8ClampedArray(p.px)
  for (let j = 0; j < pierde.length; j++) {
    if (!pierde[j]) continue
    const i = j * 4
    const [r, g, b] = [sale[i]!, sale[i + 1]!, sale[i + 2]!]
    const gris = Math.max(r, g, b) - Math.min(r, g, b) < 40
    for (let k = 0; k < 3; k++) {
      const v = sale[i + k]!
      // Un gris se voltea; un color se lleva hacia el blanco o el negro hasta que se note.
      sale[i + k] = gris ? 255 - v : fondo === 'oscuro' ? v + (255 - v) * 0.55 : v * 0.62
    }
  }
  return { ...p, px: sale }
}

/** Qué tan ancho es el trazo con que se dibuja el contorno de lo claro, en partes del ancho. */
const CONTORNO = 0.012

/** Qué parte de la orilla de una mancha clara tiene que dar a lo oscuro para contar como metida en él. */
const METIDA = 0.8

/** Lo claro metido en lo oscuro (el punto amarillo de un triángulo azul) se vuelve papel: en negro se perdería. */
function ahueca(clase: Uint8Array, w: number, h: number) {
  const n = w * h
  const visto = new Uint8Array(n)
  for (let s = 0; s < n; s++) {
    if (clase[s] !== 1 || visto[s]) continue
    visto[s] = 1
    const mancha = [s]
    let [oscuro, orilla] = [0, 0]
    for (let q = 0; q < mancha.length; q++) {
      const j = mancha[q]!
      const x = j % w
      for (const v of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w < n ? j + w : -1]) {
        if (v < 0 || clase[v] !== 1) {
          orilla++
          if (v >= 0 && clase[v] === 2) oscuro++
        } else if (!visto[v]) {
          visto[v] = 1
          mancha.push(v)
        }
      }
    }
    if (oscuro / orilla > METIDA) for (const j of mancha) clase[j] = 0
  }
}

/**
 * En una tinta: lo que se distingue del papel va en negro y lo casi blanco se queda en papel, igual que lo claro metido en
 * lo oscuro. Si lo oscuro va encima de un color claro (letras negras en un círculo amarillo), lo claro queda sólo en
 * contorno, para que se lea.
 */
export function enUnaTinta(p: Puntos): Puntos {
  const { ancho: w, alto: h, px } = p
  const n = w * h
  /** 0 papel, 1 claro, 2 oscuro. */
  const clase = new Uint8Array(n)
  let [claros, oscuros] = [0, 0]
  for (let j = 0; j < n; j++) {
    const i = j * 4
    if (px[i + 3]! < 110) continue
    const c = contraste(luz(px[i]!, px[i + 1]!, px[i + 2]!), 1)
    if (c < 1.28) continue
    clase[j] = c < 2.7 ? 1 : 2
    if (c < 2.7) claros++
    else oscuros++
  }
  ahueca(clase, w, h)
  const total = Math.max(1, claros + oscuros)
  const conContorno = oscuros / total > 0.08 && claros / total > 0.2
  const r = Math.max(1, Math.round(w * CONTORNO))
  const enOrilla = (j: number) => {
    const x = j % w
    const y = (j - x) / w
    for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) {
      const [u, v] = [x + dx, y + dy]
      if (u < 0 || v < 0 || u >= w || v >= h || !clase[v * w + u]) return true
    }
    return false
  }
  const sale = new Uint8ClampedArray(n * 4)
  for (let j = 0; j < n; j++) if (clase[j] === 2 || (clase[j] === 1 && (!conContorno || enOrilla(j)))) sale[j * 4 + 3] = 255
  return { ancho: w, alto: h, px: sale }
}

/** Cuánto de su recuadro tiene que llenar una mancha para que perder lo de adentro la deje sin sentido. */
const MANCHA = 0.5
/** Lo que se busca a cada lado de una línea para saber si sigue ahí, en puntos. */
const CERCA = 3

/**
 * De las líneas que el logo tiene por dentro (un color junto a otro), qué parte sigue viéndose en una tinta; y cuántas
 * son, contra lo que mide su orilla. Un círculo dorado con una hoja café adentro queda como un círculo negro: 0.
 */
function loDeAdentro(p: Puntos, tinta: Puntos) {
  const { ancho: w, alto: h, px } = p
  const tapado = (j: number) => px[j * 4 + 3]! > 200
  const distinto = (a: number, b: number) => Math.max(Math.abs(px[a * 4]! - px[b * 4]!), Math.abs(px[a * 4 + 1]! - px[b * 4 + 1]!), Math.abs(px[a * 4 + 2]! - px[b * 4 + 2]!)) > 28
  const negro = (j: number) => tinta.px[j * 4 + 3]! > 128
  let [lineas, quedan, orilla] = [0, 0, 0]
  // De renglón en renglón y de columna en columna: una línea se nota al pasar de un lado al otro.
  const recorre = (vueltas: number, largo: number, en: (v: number, k: number) => number) => {
    for (let v = 0; v < vueltas; v++)
      for (let k = CERCA; k < largo - CERCA; k++) {
        const [a, b] = [en(v, k - 1), en(v, k + 1)]
        if (tapado(a) !== tapado(b)) orilla++
        else if (tapado(a) && distinto(a, b)) {
          lineas++
          if (negro(en(v, k - CERCA)) !== negro(en(v, k + CERCA))) quedan++
        }
      }
  }
  recorre(h, w, (y, x) => y * w + x)
  recorre(w, h, (x, y) => y * w + x)
  return { quedan: lineas ? quedan / lineas : 1, pesan: lineas / Math.max(1, orilla) }
}

/** En una tinta casi no queda nada, o queda una mancha que perdió su dibujo: en el ticket no se va a entender. */
export function noSeLee(p: Puntos, tinta: Puntos): boolean {
  const lleno = cuenta(tinta, (i) => tinta.px[i + 3]! > 128) / (tinta.ancho * tinta.alto)
  if (lleno < 0.015 || lleno > 0.86) return true
  if (lleno < MANCHA) return false
  const { quedan, pesan } = loDeAdentro(p, tinta)
  return pesan > 0.3 && quedan < 0.3
}

// ─── Del archivo a los puntos, y de regreso ─────────────────────────────────

function enLienzo(ancho: number, alto: number) {
  const c = document.createElement('canvas')
  c.width = ancho
  c.height = alto
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new LogoNoSirve('abrir')
  return { c, ctx }
}

async function abre(archivo: File): Promise<Puntos> {
  if (!TIPOS.includes(archivo.type)) throw new LogoNoSirve(archivo.type.startsWith('image/') ? 'otra' : 'tipo')
  // Hacia arriba: uno apenas pasado no dice «pesa 5».
  if (archivo.size > PESO_MAXIMO) throw new LogoNoSirve('peso', Math.ceil((archivo.size / MEGA) * 10) / 10)
  const url = URL.createObjectURL(archivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => {
      throw new LogoNoSirve('abrir')
    })
    const w = img.naturalWidth || SIN_MEDIDAS
    const h = img.naturalHeight || SIN_MEDIDAS
    const vector = archivo.type === 'image/svg+xml'
    // El doble de lo que se guarda: al quitarle el aire todavía sobra. Un vector chico se dibuja grande.
    const k = Math.min((LADO * 2) / w, (ALTO * 3) / h, vector ? Infinity : 1)
    const { ctx } = enLienzo(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)))
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height)
    const { width, height, data } = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
    return { ancho: width, alto: height, px: data }
  } finally {
    URL.revokeObjectURL(url)
  }
}

const conLienzo = (p: Puntos) => {
  const { c, ctx } = enLienzo(p.ancho, p.alto)
  ctx.putImageData(new ImageData(new Uint8ClampedArray(p.px), p.ancho, p.alto), 0, 0)
  return c
}

/** A su tamaño final, en puntos. */
function encoge(p: Puntos): Puntos {
  const k = Math.min(1, LADO / p.ancho, ALTO / p.alto)
  if (k === 1) return p
  const { ctx } = enLienzo(Math.max(1, Math.round(p.ancho * k)), Math.max(1, Math.round(p.alto * k)))
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(conLienzo(p), 0, 0, ctx.canvas.width, ctx.canvas.height)
  const { width, height, data } = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  return { ancho: width, alto: height, px: data }
}

/** En WebP pesa la quinta parte; donde el navegador no sabe hacerlo, regresa PNG solo. La tinta siempre en PNG: nítida. */
const texto = (p: Puntos, tinta = false) => conLienzo(p).toDataURL(tinta ? 'image/png' : 'image/webp', 0.92)

/** De un archivo salen los tres. `luzLetrero`: qué tan claro es el fondo del letrero, de 0 a 1. */
export async function hacerLogo(archivo: File, luzLetrero: number): Promise<LogoNegocio> {
  const limpio = recorta(sinFondo(await abre(archivo)))
  if (!limpio) throw new LogoNoSirve('vacio')
  const p = encoge(limpio)
  const tinta = enUnaTinta(p)
  const forma = p.ancho / p.alto
  return { claro: texto(paraFondo(p, 'claro', 1)), oscuro: texto(paraFondo(p, 'oscuro', luzLetrero)), tinta: texto(tinta, true), forma, formaTinta: forma, seLee: !noSeLee(p, tinta) }
}

/** Cambia sólo uno de los tres, con la imagen tal como viene (al del ticket sí se le pone una tinta). */
export async function cambiarUno(antes: LogoNegocio, fondo: FondoLogo, archivo: File): Promise<LogoNegocio> {
  const limpio = recorta(sinFondo(await abre(archivo)))
  if (!limpio) throw new LogoNoSirve('vacio')
  const p = encoge(limpio)
  // Ya es otro: el que estaba en el servidor no trae este cambio.
  const { de: _, ...suyo } = antes
  if (fondo !== 'tinta') return { ...suyo, [fondo]: texto(p) }
  const tinta = enUnaTinta(p)
  return { ...suyo, tinta: texto(tinta, true), formaTinta: p.ancho / p.alto, seLee: !noSeLee(p, tinta) }
}

/** El de un logo, ya dibujado, para subirlo: de este lado como mucho. */
const LADO_ALLA = PIEZAS.logo.claro.lado
async function comoLienzo(src: string, lado = Infinity): Promise<HTMLCanvasElement> {
  const img = new Image()
  // Sin esto el navegador deja verla, y no leerla.
  if (!src.startsWith('data:')) img.crossOrigin = 'anonymous'
  img.src = src
  await img.decode()
  const k = Math.min(1, lado / img.naturalWidth, lado / img.naturalHeight)
  const { ctx } = enLienzo(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)))
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height)
  return ctx.canvas
}
/** Sus tres imágenes, ligeras. */
export async function piezasDelLogo({ claro, oscuro, tinta }: LogoNegocio) {
  const una = async (src: string, calidad: number) => ({ lienzo: await comoLienzo(src, LADO_ALLA), calidad, bytes: PIEZAS.logo.claro.bytes })
  return ligeras({ claro: await una(claro, 0.92), oscuro: await una(oscuro, 0.92), tinta: await una(tinta, 1) }, 'image/png')
}
/** El que está en el servidor, para tenerlo aquí: el ticket y la entrada lo llevan aunque no haya red. */
export async function traerLogo(direccion: string): Promise<Pick<LogoNegocio, 'claro' | 'oscuro' | 'tinta'>> {
  const [claro, oscuro, tinta] = await Promise.all((['claro', 'oscuro', 'tinta'] as const).map(async (cual) => (await comoLienzo(otroTamano(direccion, cual))).toDataURL(cual === 'tinta' ? 'image/png' : 'image/webp', 0.92)))
  return { claro, oscuro, tinta }
}

/** Qué tan claro es un color «#rrggbb», de 0 a 1. */
export const luzDe = (color: string) => luz(...([1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number]))
