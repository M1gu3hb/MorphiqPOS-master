import type { TonoMaqueta } from '~/tokens'

// LO PINTADO: lo que se lee en la maqueta y en la fachada. Aparte de los objetos y sin three.js, porque la versión ligera
// pinta lo mismo encima de una imagen: el letrero, la dirección en el canto, la placa de la calle y el logo del papel.

export type Rotulos = {
  nombre: string
  /** Completa, como se lee en el canto: «Orizaba 118, Roma Norte». */
  direccion: string
  /** El logo que va en el letrero; sin `soloLogo` lleva el nombre a un lado. */
  logo: HTMLImageElement | null
  soloLogo: boolean
  /** El de una tinta, para el papel. */
  tinta: HTMLImageElement | null
}
type Luz = { noche: boolean; tono: TonoMaqueta }
type Lienzo = CanvasRenderingContext2D

const LETRA = 'Geist, sans-serif'
export const LETRERO = [1400, 300] as const
export const CANTO = [1400, 110] as const
export const PAPEL = [300, 460] as const
export const PLACA = [536, 392] as const
export const CARTEL = [420, 260] as const
/** El canto de la banqueta es más largo que el de la maqueta. */
export const CANTO_CALLE = [2000, 120] as const
export const LETRA_CANTO = 84

/** Mete una imagen en un recuadro, entera y centrada. */
export function encaja(c: Lienzo, img: HTMLImageElement, x: number, y: number, ancho: number, alto: number) {
  const k = Math.min(ancho / img.width, alto / img.height)
  c.drawImage(img, x + (ancho - img.width * k) / 2, y + (alto - img.height * k) / 2, img.width * k, img.height * k)
}

/** Lo de adentro del local no va en la placa: «Local 3-B», «Int. 4», «Piso 2». */
const ADENTRO = /[\s,]+(?:local|loc|interior|int|departamento|depto|despacho|desp|piso|planta|nivel|bodega)\b\.?\s*[\w-]*\s*$/iu
const NUMERO = /^(.+?)[\s,]+(?:n[úu]mero\s*|n[úu]m\.?\s*|no\.\s*|#\s*)?(\d[\w./-]*|s\/n)$/iu

/** «Orizaba 118» → la calle y su número, para la placa. El número es el último: «Av. 5 de Mayo 24» es el 24. */
export function calleYNumero(calle: string) {
  let sin = calle.trim()
  while (ADENTRO.test(sin)) sin = sin.replace(ADENTRO, '')
  const m = NUMERO.exec(sin)
  return m ? { calle: m[1]!, numero: m[2]! } : { calle: sin, numero: '' }
}

/** Parte un nombre en dos renglones parejos. */
export function enDos(nombre: string): readonly [string, string] {
  const palabras = nombre.trim().split(/\s+/)
  let corte = 1
  let peor = Infinity
  for (let i = 1; i < palabras.length; i++) {
    const largo = Math.max(palabras.slice(0, i).join(' ').length, palabras.slice(i).join(' ').length)
    if (largo < peor) [peor, corte] = [largo, i]
  }
  return [palabras.slice(0, corte).join(' '), palabras.slice(corte).join(' ')]
}

const anchoDe = (c: Lienzo, texto: string, peso: number, talla: number) => {
  c.font = `${peso} ${talla}px ${LETRA}`
  return c.measureText(texto).width
}
/** La talla con la que cabe entero: se achica, nunca se corta. */
const queQuepa = (c: Lienzo, texto: string, peso: number, talla: number, cabe: number) => Math.min(talla, (talla * cabe) / Math.max(1, anchoDe(c, texto, peso, talla)))

// Medidas del letrero, en su lienzo.
const ORILLA = 60
const LADO_LOGO = 200
/** Más chica que esto, el nombre va en dos renglones. */
const TALLA_MINIMA = 84

/**
 * El letrero: el logo y el nombre, centrados. Un nombre larguísimo se parte en dos renglones en vez de quedar chiquito, y
 * un logo muy ancho va arriba del nombre, de lado a lado.
 */
export function pintaLetrero(c: Lienzo, w: number, h: number, { noche, nombre, logo, soloLogo }: Rotulos & Luz) {
  if (soloLogo && logo) return encaja(c, logo, ORILLA, 14, w - ORILLA * 2, h - 28)
  c.fillStyle = noche ? '#ffe2b0' : '#fff6e6'
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  const forma = logo ? logo.width / logo.height : 0
  if (logo && forma > 3) {
    encaja(c, logo, 90, 34, w - 180, 112)
    const talla = queQuepa(c, nombre, 500, 104, w - 180)
    const x = (w - anchoDe(c, nombre, 500, talla)) / 2
    return c.fillText(nombre, x, 218)
  }
  const lado = logo ? LADO_LOGO * Math.max(1, forma) : 0
  const aire = logo ? 34 : 0
  const cabe = w - ORILLA * 2 - lado - aire
  let renglones: readonly string[] = [nombre]
  let talla = queQuepa(c, nombre, 500, 158, cabe)
  if (talla < TALLA_MINIMA && nombre.trim().includes(' ')) {
    renglones = enDos(nombre)
    talla = Math.min(...renglones.map((r) => queQuepa(c, r, 500, 104, cabe)))
  }
  const largo = Math.max(...renglones.map((r) => anchoDe(c, r, 500, talla)))
  const x = (w - largo - lado - aire) / 2
  if (logo) encaja(c, logo, x, (h - LADO_LOGO) / 2, lado, LADO_LOGO)
  c.font = `500 ${talla}px ${LETRA}`
  renglones.forEach((r, i) => c.fillText(r, x + lado + aire, h / 2 + 8 + (i - (renglones.length - 1) / 2) * talla * 1.16))
}

/** La dirección, grabada en el canto del piso o de la banqueta. */
export function pintaCanto(c: Lienzo, w: number, h: number, { noche, direccion }: Pick<Rotulos & Luz, 'noche' | 'direccion'>, talla = 74) {
  c.fillStyle = noche ? '#ffe8cf' : '#5a4a3c'
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.font = `500 ${queQuepa(c, direccion, 500, talla, w)}px ${LETRA}`
  c.fillText(direccion, 0, h / 2 + 4)
}

/** La placa esmaltada con la calle y el número. */
export function pintaPlaca(c: Lienzo, w: number, h: number, calleCompleta: string) {
  const { calle, numero } = calleYNumero(calleCompleta)
  c.fillStyle = '#ffffff'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const escribe = (texto: string, peso: number, talla: number, y: number) => {
    c.font = `${peso} ${queQuepa(c, texto, peso, talla, w - 80)}px ${LETRA}`
    c.fillText(texto, w / 2, y)
  }
  if (!numero) return escribe(calle, 500, 110, h / 2)
  escribe(calle, 500, 78, h * 0.27)
  escribe(numero, 600, 190, h * 0.65)
}

/** «13:00 a 23:00» va en dos renglones, a la mitad; uno más largo, como se pueda. */
export function enLaPuerta(horario: string): readonly string[] {
  const [, abre, cierra] = /^(\S.*?)\s*(?:\ba\b|[-–—])\s*(\S.*)$/.exec(horario) ?? []
  if (abre && cierra) return [abre, `a ${cierra}`]
  return horario.length > 9 && horario.includes(' ') ? enDos(horario) : [horario]
}
/** El cartelito de la puerta: a qué horas abre. Sin horario no hay cartel. */
export function pintaCartel(c: Lienzo, w: number, h: number, horario: string) {
  if (!horario) return
  c.fillStyle = '#fffaf2'
  c.beginPath()
  c.roundRect(0, 0, w, h, 26)
  c.fill()
  const renglones = enLaPuerta(horario)
  c.fillStyle = '#1b1a22'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = `700 ${Math.min(...renglones.map((r) => queQuepa(c, r, 700, 104, w - 44)))}px ${LETRA}`
  renglones.forEach((r, i) => c.fillText(r, w / 2, h / 2 + (i - (renglones.length - 1) / 2) * 102))
}

/** El logo en la cabeza del papel de la impresora. */
export const pintaPapel = (c: Lienzo, w: number, tinta: HTMLImageElement) => encaja(c, tinta, 60, 10, w - 120, 112)

type Punto = readonly [x: number, y: number]

/**
 * Pinta algo plano donde se ve inclinado en una imagen: por tiras angostas, cada una con su propia inclinación. `esquinas`
 * va de 0 a 1: arriba izquierda, arriba derecha, abajo derecha y abajo izquierda (maqueta/sitios.ts).
 */
export function pintaInclinado(c: Lienzo, esquinas: readonly Punto[], [ancho, alto]: readonly [number, number], pinta: (c: Lienzo, w: number, h: number) => void, tiras = 48) {
  const plano = document.createElement('canvas')
  plano.width = ancho
  plano.height = alto
  const p = plano.getContext('2d')
  if (!p || esquinas.length !== 4) return
  pinta(p, ancho, alto)
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = esquinas.map(([x, y]) => [x * c.canvas.width, y * c.canvas.height]) as unknown as [Punto, Punto, Punto, Punto]
  // La perspectiva que lleva un cuadrado de lado 1 a esas cuatro esquinas.
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3]
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3]
  const det = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / det
  const h = (dx1 * dy3 - dx3 * dy1) / det
  const en = (u: number, v: number): Punto => {
    const k = g * u + h * v + 1
    return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / k, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / k]
  }
  c.save()
  c.imageSmoothingQuality = 'high'
  for (let i = 0; i < tiras; i++) {
    const [a, b] = [i / tiras, (i + 1) / tiras]
    const w = ancho / tiras
    const [ax, ay] = en(a, 0)
    const [bx, by] = en(b, 0)
    const [cx, cy] = en((a + b) / 2, 0)
    const [ex, ey] = en((a + b) / 2, 1)
    c.setTransform((bx - ax) / w, (by - ay) / w, (ex - cx) / alto, (ey - cy) / alto, ax, ay)
    c.drawImage(plano, a * ancho, 0, w, alto, 0, 0, w, alto)
  }
  c.restore()
}
