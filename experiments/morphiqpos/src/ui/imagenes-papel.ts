import { encode } from 'uqr'

import { ARCHIVOS_LOGO, hayLogo } from './logo'

// Las dos imágenes de un papel, el logo de una tinta y el código QR, como las pide cada salida: puntos en blanco y negro
// para la térmica, trazo para la pantalla y el HTML, y el dibujo para la imagen que se comparte.
//
// El logo es un archivo: hay que traerlo, y armar un papel no espera a nadie (es síncrono). Por eso se trae antes
// (`traerImagenes`) y quien arma el papel usa lo que ya esté: si el logo no llegó, sale el nombre en letras. El QR se
// calcula aquí mismo (uqr, MIT, sin servicios externos) y siempre está.

/** Lo que miden, en partes del ancho del papel: es lo mismo en 58 y en 80 mm, y en las cuatro salidas. */
export const ANCHO_LOGO = 0.68
export const ANCHO_QR = 0.32

// ─── El logo ────────────────────────────────────────────────────────────────

const ARCHIVO = ARCHIVOS_LOGO.ticket('stack')
const LETRA = '/fonts/geist-mono.woff2'

let dibujo: HTMLImageElement | null = null
let trazo: string | null = null
let letra: string | null = null
const enCamino = new Map<string, Promise<void>>()

/** Pide algo una sola vez. Nunca rechaza, y lo que falló se puede volver a pedir. */
function unaVez(clave: string, traer: () => Promise<void>) {
  const ya = enCamino.get(clave)
  if (ya) return ya
  const p = traer().catch(() => void enCamino.delete(clave))
  enCamino.set(clave, p)
  return p
}

const traerDibujo = () =>
  unaVez('dibujo', async () => {
    const img = new Image()
    img.src = ARCHIVOS_LOGO.carpeta + ARCHIVO
    await img.decode()
    dibujo = img
  })
const traerTrazo = () =>
  unaVez('trazo', async () => {
    const r = await fetch(ARCHIVOS_LOGO.carpeta + ARCHIVO)
    const t = await r.text()
    if (!r.ok || !t.trimStart().startsWith('<svg')) throw new Error('no es el logo')
    trazo = t
  })
const traerLetra = () =>
  unaVez('letra', async () => {
    const r = await fetch(LETRA)
    if (!r.ok) throw new Error('sin letra')
    const b = new Uint8Array(await r.arrayBuffer())
    let s = ''
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
    letra = `data:font/woff2;base64,${btoa(s)}`
  })

/**
 * Trae el logo (y, para el HTML, su trazo y la letra, que viajan dentro del documento). Se resuelve aunque algo falle:
 * lo que no llegó tiene su respaldo.
 */
export async function traerImagenes({ paraHtml = false } = {}) {
  const pedidos = hayLogo(ARCHIVO) ? [traerDibujo()] : []
  if (paraHtml) {
    if (hayLogo(ARCHIVO)) pedidos.push(traerTrazo())
    pedidos.push(traerLetra())
  }
  await Promise.all(pedidos)
}

/** El logo para dibujarlo en un lienzo, si ya llegó. */
export const logoEnDibujo = () => dibujo
/**
 * El logo como trazo, para incrustarlo en el HTML, si ya llegó. Va en negro puro: una térmica no tiene grises, y con la
 * tinta de la pantalla (#141418) el controlador de Windows la salpicaría de puntos blancos.
 */
export const logoEnTrazo = () => trazo?.replace(/#141418/gi, '#000') ?? null
/** Geist Mono incrustada, para el HTML, si ya llegó. */
export const letraIncrustada = () => letra

// ─── Los puntos de la térmica ───────────────────────────────────────────────

/** Un dibujo en puntos: 1 es negro, ocho por byte, fila por fila (lo que pide GS v 0). */
export type Mapa = { bytesPorFila: number; alto: number; puntos: Uint8Array }

/** El ancho del papel en puntos del cabezal: imprime 48 de 58 mm, o 72 de 80. */
export const papelEnPuntos = (cabezal: number) => (cabezal <= 432 ? (cabezal * 58) / 48 : (cabezal * 80) / 72)

/** Un mapa del ancho del cabezal con un dibujo de `w` × `h` centrado (el aire va dentro: no todas centran una imagen). */
function mapaCentrado(cabezal: number, w: number, h: number, arriba: number, abajo: number, negro: (x: number, y: number) => boolean): Mapa {
  const bytesPorFila = Math.floor(cabezal / 8)
  const izq = Math.floor((bytesPorFila * 8 - w) / 2)
  const alto = arriba + h + abajo
  const puntos = new Uint8Array(bytesPorFila * alto)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (negro(x, y)) {
        const px = izq + x
        puntos[(arriba + y) * bytesPorFila + (px >> 3)]! |= 0x80 >> (px & 7)
      }
  return { bytesPorFila, alto, puntos }
}

const mapasDelLogo = new Map<number, Mapa>()
/** El logo en puntos para un cabezal de `cabezal` puntos (384 en 58 mm, 576 en 80), si ya llegó. */
export function logoEnPuntos(cabezal: number): Mapa | null {
  const ya = mapasDelLogo.get(cabezal)
  if (ya || !dibujo) return ya ?? null
  const w = Math.min(Math.round(papelEnPuntos(cabezal) * ANCHO_LOGO), cabezal - (cabezal % 8))
  const h = Math.round((w * dibujo.naturalHeight) / dibujo.naturalWidth)
  const lienzo = document.createElement('canvas')
  lienzo.width = w
  lienzo.height = h
  const ctx = lienzo.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(dibujo, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  // Blanco o negro, sin medios tonos: el punto se quema si la tinta cubre más de la mitad.
  const mapa = mapaCentrado(cabezal, w, h, 0, 20, (x, y) => px[(y * w + x) * 4 + 1]! < 128)
  mapasDelLogo.set(cabezal, mapa)
  return mapa
}

// ─── El código QR ───────────────────────────────────────────────────────────

type Qr = { lado: number; celdas: readonly (readonly boolean[])[] }
const codigos = new Map<string, Qr>()
/** Un QR con 15 % de corrección (M): aguanta un doblez o una línea sin quemar. */
function qrDe(dato: string): Qr {
  const ya = codigos.get(dato)
  if (ya) return ya
  const { size, data } = encode(dato, { ecc: 'M', border: 0 })
  const qr = { lado: size, celdas: data }
  codigos.set(dato, qr)
  return qr
}

/** El QR en trazo: un `path` sobre un lienzo de `lado` × `lado`, con cada tira de cuadros en una sola pieza. */
export function qrEnTrazo(dato: string): { lado: number; d: string } {
  const { lado, celdas } = qrDe(dato)
  let d = ''
  celdas.forEach((fila, y) => {
    for (let x = 0; x < lado; x++) {
      if (!fila[x]) continue
      const x0 = x
      while (x + 1 < lado && fila[x + 1]) x++
      d += `M${x0} ${y}h${x + 1 - x0}v1H${x0}z`
    }
  })
  return { lado, d }
}

/** Cuántos puntos mide cada cuadro del QR en la térmica (enteros: así todos salen iguales; 8 puntos son 1 mm). */
export const cuadroDeQr = (dato: string, cabezal: number) => Math.max(3, Math.round((papelEnPuntos(cabezal) * ANCHO_QR) / qrDe(dato).lado))

/** El QR en puntos, con aire arriba y abajo para que se lea. */
export function qrEnPuntos(dato: string, cabezal: number): Mapa {
  const { lado, celdas } = qrDe(dato)
  const c = cuadroDeQr(dato, cabezal)
  return mapaCentrado(cabezal, lado * c, lado * c, c * 2, c * 3, (x, y) => celdas[Math.floor(y / c)]![Math.floor(x / c)]!)
}
