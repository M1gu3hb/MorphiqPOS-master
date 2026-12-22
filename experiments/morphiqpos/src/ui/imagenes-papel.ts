import { encode } from 'uqr'

import { conMarca } from '~/data/negocio'
import { negocio } from '~/site/negocio-vivo'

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

/** Lo más ancho que va un logo del negocio, y lo que mide de alto si es cuadrado: más ancho, más bajo. */
const ANCHO_SUYO = 0.764
const ALTO_SUYO = 0.264
const LETRA = '/fonts/geist-mono.woff2'

/** El logo de una tinta que toca ahora: de dónde se trae y cuánto mide de ancho, en partes del papel. */
export type LogoDePapel = Readonly<{ src: string; ancho: number }>
export const anchoDeLogo = (forma: number) => Math.min(ANCHO_SUYO, ALTO_SUYO * forma)
/** `suyo`: con la cabeza del negocio (ui/papeles.ts), donde la marca va a lo ancho. `null` si el negocio no tiene logo. */
export function logoDePapel(suyo = negocio().propio): LogoDePapel | null {
  const n = negocio()
  if (n.logo) return { src: n.logo.tinta, ancho: anchoDeLogo(n.logo.formaTinta) }
  const archivo = ARCHIVOS_LOGO.ticket(suyo ? 'full' : 'stack')
  if (!conMarca(n) || !hayLogo(archivo)) return null
  return { src: ARCHIVOS_LOGO.carpeta + archivo, ancho: suyo ? ANCHO_SUYO : ANCHO_LOGO }
}

let dibujo: { src: string; img: HTMLImageElement } | null = null
let trazo: { src: string; html: string } | null = null
let letra: string | null = null
let letraEnCamino: Promise<void> | null = null

const traerDibujo = async (src: string) => {
  if (dibujo?.src === src) return
  const img = new Image()
  img.src = src
  await img.decode()
  dibujo = { src, img }
}
const traerTrazo = async (src: string) => {
  if (trazo?.src === src) return
  // El del negocio es una imagen: viaja tal cual dentro del documento.
  if (src.startsWith('data:')) {
    trazo = { src, html: `<img src="${src}" alt="">` }
    return
  }
  const r = await fetch(src)
  const t = await r.text()
  if (!r.ok || !t.trimStart().startsWith('<svg')) throw new Error('no es el logo')
  // Va en negro puro: una térmica no tiene grises, y con la tinta de la pantalla (#141418) el controlador de Windows la
  // salpicaría de puntos blancos.
  trazo = { src, html: t.replace(/#141418/gi, '#000') }
}
/** La letra se pide una sola vez; si falló, se puede volver a pedir. */
const traerLetra = () =>
  (letraEnCamino ??= (async () => {
    const r = await fetch(LETRA)
    if (!r.ok) throw new Error('sin letra')
    const b = new Uint8Array(await r.arrayBuffer())
    let s = ''
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
    letra = `data:font/woff2;base64,${btoa(s)}`
  })().catch(() => {
    letraEnCamino = null
  }))

/**
 * Trae el logo (y, para el HTML, su trazo y la letra, que viajan dentro del documento). Se resuelve aunque algo falle:
 * lo que no llegó tiene su respaldo.
 */
export async function traerImagenes({ paraHtml = false } = {}) {
  const logo = logoDePapel()
  const nada = () => {}
  const pedidos = logo ? [traerDibujo(logo.src).catch(nada)] : []
  if (paraHtml) {
    if (logo) pedidos.push(traerTrazo(logo.src).catch(nada))
    pedidos.push(traerLetra())
  }
  await Promise.all(pedidos)
}

/** El logo para dibujarlo en un lienzo, si ya llegó, con su ancho en partes del papel. */
export function logoEnDibujo() {
  const logo = logoDePapel()
  return logo && dibujo?.src === logo.src ? { img: dibujo.img, ancho: logo.ancho } : null
}
/** El logo para incrustarlo en el HTML, si ya llegó: en trazo el de la marca, como imagen el del negocio. */
export function logoEnTrazo() {
  const logo = logoDePapel()
  return logo && trazo?.src === logo.src ? { html: trazo.html, ancho: logo.ancho } : null
}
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

const mapasDelLogo = new Map<number, { src: string; mapa: Mapa }>()
/** El logo en puntos para un cabezal de `cabezal` puntos (384 en 58 mm, 576 en 80), si ya llegó. */
export function logoEnPuntos(cabezal: number): Mapa | null {
  const logo = logoEnDibujo()
  if (!logo) return null
  const { img } = logo
  const ya = mapasDelLogo.get(cabezal)
  if (ya?.src === img.src) return ya.mapa
  const w = Math.min(Math.round(papelEnPuntos(cabezal) * logo.ancho), cabezal - (cabezal % 8))
  const h = Math.round((w * img.naturalHeight) / img.naturalWidth)
  const lienzo = document.createElement('canvas')
  lienzo.width = w
  lienzo.height = h
  const ctx = lienzo.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  // Blanco o negro, sin medios tonos: el punto se quema si la tinta cubre más de la mitad.
  const mapa = mapaCentrado(cabezal, w, h, 0, 20, (x, y) => px[(y * w + x) * 4 + 1]! < 128)
  mapasDelLogo.set(cabezal, { src: img.src, mapa })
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
