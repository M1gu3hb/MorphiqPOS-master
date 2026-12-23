import { importe, PLATILLO, PRECIO, type Renglon } from '~/data/cuenta-de-cien'
import { RESORTES } from '~/tokens'

import { Muelle } from './muelle'

// EL PAPEL DE LA CUENTA (P03), pintado en un lienzo: el mismo para el 3D y para la versión ligera. Sus renglones se abren y
// se cierran en su lugar, sus cifras ruedan y el marcador pasa por el que cambió.

/** Lo que mide el lienzo. El papel mide de ancho todo; de alto, lo que lleve escrito. */
export const PAPEL = { ancho: 1000, alto: 1640 } as const
const TINTA = '#17171c'
const MARCADOR = '#ffe04a'
const ORILLA = 66
const LETRA = 50
const RENGLON = 86
const GRANDE = { letra: 96, alto: 146 } as const
const DIENTE = 26
/** Lo que tapa la pinza. */
const ARRIBA = 142
/** El logo va a este ancho, si no queda más alto que esto. */
const LOGO = { ancho: 600, alto: 210 } as const
/** El nombre de quien no tiene logo. */
const NOMBRE = 76
/** Lo que mide de ancho cada letra: Geist Mono. */
const PASO = 0.6
type Lienzo = CanvasRenderingContext2D
const mono = (talla: number, peso = 400) => `${peso} ${talla}px "Geist Mono"`
const suave = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4)

/** Un texto que rueda: cada cifra gira hasta la suya; lo demás se funde. Los importes cuentan sus lugares desde la derecha. */
class Rodillo {
  private antes: string
  private ahora: string
  private t = 1
  constructor(
    texto: string,
    private readonly desde: 'izquierda' | 'derecha',
  ) {
    this.antes = this.ahora = texto
  }
  pon(texto: string) {
    if (texto === this.ahora) return
    this.antes = this.ahora
    this.ahora = texto
    this.t = 0
  }
  paso(dt: number) {
    this.t = Math.min(1, this.t + dt / 0.85)
  }
  asienta() {
    this.t = 1
  }
  get quieto() {
    return this.t >= 1
  }
  pinta(c: Lienzo, orilla: number, base: number, talla: number) {
    const derecha = this.desde === 'derecha'
    const letra = (texto: string, i: number) => texto[derecha ? texto.length - 1 - i : i]
    const paso = talla * PASO
    const n = Math.max(this.antes.length, this.ahora.length)
    c.textAlign = 'center'
    for (let i = 0; i < n; i++) {
      const a = letra(this.antes, i)
      const b = letra(this.ahora, i)
      const x = orilla + (derecha ? -1 : 1) * paso * (i + 0.5)
      const t = suave(this.t * 1.35 - i * 0.05)
      if (a === b || t >= 1) {
        if (b) c.fillText(b, x, base)
        continue
      }
      if (a && b && /\d/.test(a) && /\d/.test(b)) {
        const va = Number(a) + (Number(b) - Number(a)) * t
        const entero = Math.floor(va)
        const resto = va - entero
        c.save()
        c.beginPath()
        c.rect(x - paso / 2, base - talla * 0.86, paso, talla * 1.08)
        c.clip()
        c.fillText(String(entero), x, base - resto * talla * 1.05)
        if (resto > 0) c.fillText(String(entero + 1), x, base + (1 - resto) * talla * 1.05)
        c.restore()
        continue
      }
      const alfa = c.globalAlpha
      if (a) {
        c.globalAlpha = alfa * (1 - t)
        c.fillText(a, x, base)
      }
      if (b) {
        c.globalAlpha = alfa * t
        c.fillText(b, x, base)
      }
      c.globalAlpha = alfa
    }
    c.textAlign = 'left'
  }
}

type Vivo = { r: Renglon; esta: Muelle; marca: Muelle; der: Rodillo; izq: Rodillo }
const nuevo = (r: Renglon): Vivo => ({ r, esta: new Muelle(RESORTES.suave), marca: new Muelle(RESORTES.suave), der: new Rodillo(r.der ?? '', 'derecha'), izq: new Rodillo(r.izq, 'izquierda') })

export class Papel {
  private vivos: Vivo[] = []

  /** `cabeza`: el logo del negocio o, si no tiene, su nombre. `corto`: sin ella ni mesa, para el teléfono; así las cuentas salen más grandes. */
  constructor(
    private readonly cabeza: HTMLImageElement | string,
    public corto = false,
  ) {}

  /** Cambia lo que dice. `quieto`: sin moverse. */
  viste(renglones: readonly Renglon[], quieto: boolean) {
    const queda = (v: Vivo) => renglones.some((x) => x.id === v.r.id)
    const orden: Vivo[] = []
    let desde = 0
    for (const r of renglones) {
      const i = this.vivos.findIndex((v) => v.r.id === r.id)
      const v = this.vivos[i]
      if (!v) {
        orden.push(nuevo(r))
        continue
      }
      // Los que se van se quedan en su sitio mientras se cierran.
      orden.push(...this.vivos.slice(desde, i).filter((x) => !queda(x)), v)
      v.r = r
      v.der.pon(r.der ?? '')
      v.izq.pon(r.izq)
      desde = Math.max(desde, i + 1)
    }
    orden.push(...this.vivos.slice(desde).filter((v) => !queda(v)))
    this.vivos = [...new Set(orden)]
    for (const v of this.vivos) {
      v.esta.meta = queda(v) ? 1 : 0
      v.marca.meta = queda(v) && v.r.marca ? 1 : 0
    }
    if (quieto) this.asienta()
  }

  /** Todo a su lugar, de un golpe. */
  asienta() {
    for (const v of this.vivos) {
      v.esta.salta(v.esta.meta)
      v.marca.salta(v.marca.meta)
      v.der.asienta()
      v.izq.asienta()
    }
    this.vivos = this.vivos.filter((v) => v.esta.meta)
  }

  /** Avanza. Contesta si falta algo por moverse. */
  paso(dt: number): boolean {
    let sigue = false
    for (const v of this.vivos) {
      v.esta.paso(dt)
      // El marcador espera a que el renglón esté abierto.
      if (v.esta.valor > 0.6 || !v.marca.meta) v.marca.paso(dt)
      v.der.paso(dt)
      v.izq.paso(dt)
      sigue ||= !v.esta.quieto || v.marca.valor !== v.marca.meta || !v.der.quieto || !v.izq.quieto
    }
    this.vivos = this.vivos.filter((v) => v.esta.meta || !v.esta.quieto)
    return sigue
  }

  pinta(c: Lienzo) {
    const { ancho, alto } = PAPEL
    c.clearRect(0, 0, ancho, alto)
    const filas = this.vivos.map((v) => ({ v, alto: (v.r.grande ? GRANDE.alto : RENGLON) * Math.max(0, v.esta.valor) }))
    const cabeza = this.corto ? null : this.mideCabeza()
    const largo = ARRIBA + (cabeza ? cabeza.h + 40 + RENGLON + 62 : 0) + RENGLON + 62 + filas.reduce((s, f) => s + f.alto, 0) + 96 + DIENTE
    this.hoja(c, largo)
    c.fillStyle = TINTA
    c.textBaseline = 'alphabetic'
    let y = ARRIBA
    const guiones = () => {
      for (let x = ORILLA; x < ancho - ORILLA; x += 15) c.fillRect(x, y + 28, 9, 4)
      y += 62
    }
    if (cabeza) {
      cabeza.pinta(c, y)
      y += cabeza.h + 40
      c.font = mono(LETRA * 0.9)
      c.textAlign = 'center'
      c.fillText('Mesa 5 · Cuenta de muestra', ancho / 2, y + RENGLON * 0.6)
      c.textAlign = 'left'
      y += RENGLON
      guiones()
    }
    c.font = mono(LETRA)
    c.fillText(`1  ${PLATILLO}`, ORILLA, y + RENGLON * 0.66)
    c.textAlign = 'right'
    c.fillText(importe(PRECIO), ancho - ORILLA, y + RENGLON * 0.66)
    c.textAlign = 'left'
    y += RENGLON
    guiones()
    for (const { v, alto: h } of filas) {
      if (h >= 1) this.renglon(c, v, y, h)
      y += h
    }
  }

  private mideCabeza(): { h: number; pinta: (c: Lienzo, y: number) => void } {
    const { cabeza } = this
    const centro = PAPEL.ancho / 2
    if (typeof cabeza === 'string') {
      const talla = Math.min(NOMBRE, (PAPEL.ancho - ORILLA * 2) / Math.max(1, cabeza.length) / PASO)
      return {
        h: NOMBRE,
        pinta: (c, y) => {
          c.font = mono(talla, 600)
          c.textAlign = 'center'
          c.fillText(cabeza, centro, y + NOMBRE * 0.8)
        },
      }
    }
    const k = Math.min(LOGO.ancho / cabeza.naturalWidth, LOGO.alto / cabeza.naturalHeight)
    const [w, h] = [cabeza.naturalWidth * k, cabeza.naturalHeight * k]
    return { h, pinta: (c, y) => c.drawImage(cabeza, centro - w / 2, y, w, h) }
  }

  /** El papel: blanco, con sus dientes abajo. */
  private hoja(c: Lienzo, largo: number) {
    const { ancho } = PAPEL
    const dientes = 28
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(ancho, 0)
    c.lineTo(ancho, largo - DIENTE)
    for (let i = dientes; i > 0; i--) {
      const x = (i / dientes) * ancho
      c.lineTo(x - ancho / dientes / 2, largo)
      c.lineTo(x - ancho / dientes, largo - DIENTE)
    }
    c.closePath()
    c.fill()
  }

  /** Uno, abierto hasta `h`. */
  private renglon(c: Lienzo, v: Vivo, y: number, h: number) {
    const talla = v.r.grande ? GRANDE.letra : LETRA
    const entero = v.r.grande ? GRANDE.alto : RENGLON
    c.save()
    c.beginPath()
    c.rect(0, y, PAPEL.ancho, h)
    c.clip()
    if (v.marca.valor > 0.01) this.marcador(c, y + entero * 0.08, entero * 0.86, Math.min(1.02, v.marca.valor))
    c.globalAlpha = Math.min(1, Math.max(0, v.esta.valor))
    c.fillStyle = TINTA
    c.font = mono(talla, v.r.grande ? 700 : v.r.marca ? 600 : 400)
    const base = y + entero * (v.r.grande ? 0.7 : 0.66)
    v.izq.pinta(c, ORILLA, base, talla)
    v.der.pinta(c, PAPEL.ancho - ORILLA, base, talla)
    c.restore()
  }

  /** Una pasada de marcador, con sus orillas de mano. */
  private marcador(c: Lienzo, y: number, h: number, hasta: number) {
    const de = ORILLA - 34
    const a = de + (PAPEL.ancho - de * 2) * hasta
    c.save()
    c.globalCompositeOperation = 'multiply'
    c.fillStyle = MARCADOR
    c.globalAlpha = 0.92
    c.beginPath()
    c.moveTo(de + 8, y + 7)
    c.bezierCurveTo(de + 260, y - 3, a - 300, y + 9, a - 4, y + 2)
    c.quadraticCurveTo(a + 14, y + h * 0.5, a - 8, y + h - 3)
    c.bezierCurveTo(a - 260, y + h + 5, de + 300, y + h - 7, de + 2, y + h - 1)
    c.quadraticCurveTo(de - 12, y + h * 0.5, de + 8, y + 7)
    c.fill()
    c.restore()
  }
}

const LETRAS = [...[400, 600, 700].map((p) => `${p} 40px "Geist Mono"`), ...[300, 500, 600].map((p) => `${p} 40px Geist`)]
/** Lo que se pinta en un lienzo tiene que haber llegado antes: las letras y el logo. Sin logo, o si no llega, va el nombre. */
export async function cabezaLista(logo: string | null, nombre: string): Promise<HTMLImageElement | string> {
  await Promise.all(LETRAS.map((f) => document.fonts.load(f)))
  if (!logo) return nombre
  const img = Object.assign(new Image(), { src: logo })
  return img.decode().then(
    () => img,
    () => nombre,
  )
}
