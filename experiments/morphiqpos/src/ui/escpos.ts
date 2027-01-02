import { logoDiceNombre, negocio } from '~/data/negocio'
import { fechaDePapel } from '~/data/restaurante'

import { ANCHO_LOGO, cuadroDeQr, letraIncrustada, logoEnPuntos, logoEnTrazo, papelEnPuntos, qrEnPuntos, qrEnTrazo, type Mapa } from './imagenes-papel'
import { partesDeCorte, partesDePrueba, partesDeTicket, type DatosCorte, type DatosTicket, type Parte } from './papeles'

// Un papel (ui/papeles.ts) puesto en renglones para la impresora: en bytes ESC/POS, que van por el puente de la app
// (.exe / .apk) a la térmica, y en HTML, para las de Windows con controlador. La imagen que se comparte
// (site/compartir.ts) se dibuja con los mismos renglones.
//
// Las letras van como texto: salen nítidas, rápido y en cualquier rollo. El logo y el QR van como imagen (GS v 0): puntos
// en blanco y negro, del ancho del cabezal, en franjas para no llenarle la memoria a la impresora. Si el logo todavía no
// llega (ui/imagenes-papel.ts), sale el nombre en letras.
//
// Arranque: ESC @ (borra modos), FS . (sale del modo chino de Sunmi y de las genéricas: sin esto los acentos salen como
// letras chinas), ESC R 0 (juego de EUA: que $ sea $) y ESC t n con la página de códigos del perfil de la app (CP850 si
// no trae: la que tienen todas, Epson, Xprinter, Sunmi y las genéricas de 58 mm). Al final, el avance y el corte del
// perfil (si no trae: GS V B 0, avanza hasta la cuchilla y corta parcial; sin cuchilla, sólo avanza).
//
// Las columnas dependen de la impresora, no sólo del rollo: 48 en una de 80 mm a 203 ppp, 42 en una TM-T88, 32 en una
// de 58 mm. Se toman del perfil de la app si las trae (`columnas`, o los `puntos` del cabezal ÷ 12) y si no, del ancho
// de papel del panel. Las filas de dos lados (nombre y monto) se arman con espacios, sin ESC a.

/** Los cortes que guarda el laboratorio de calibración en el perfil (los mismos nombres de la página de producción). */
export type Corte = 'completo' | 'parcial' | 'completo-con-avance' | 'parcial-con-avance' | 'ninguno'
/** Las páginas de códigos que guarda el perfil. */
export type PaginaDeCodigos = 'cp437' | 'cp850' | 'cp858' | 'windows1252' | 'iso88591'

export type OpcionesEscpos = {
  columnas: number
  /** Los puntos del cabezal a lo ancho, para las imágenes: 384 en 58 mm, 576 en 80. Sin ellos, los de las columnas. */
  puntos?: number
  /** Líneas en blanco antes de cortar. */
  avance?: number
  /** Cómo corta (GS V). `ninguno`: la impresora no tiene cuchilla (se avanza para cortar a mano). */
  corte?: Corte
  pagina?: PaginaDeCodigos
}

/** `GS V`: 0 y 1 cortan donde está el papel; 65 y 66 avanzan hasta la cuchilla y cortan. */
export const BYTES_DE_CORTE: Record<Exclude<Corte, 'ninguno'>, readonly number[]> = {
  completo: [0x1d, 0x56, 0x00],
  parcial: [0x1d, 0x56, 0x01],
  'completo-con-avance': [0x1d, 0x56, 0x41, 0x00],
  'parcial-con-avance': [0x1d, 0x56, 0x42, 0x00],
}
/** `ESC t n` de cada página (ISO 8859-1 no viene en las térmicas: va como Windows-1252, que la contiene). */
export const ESC_T: Record<PaginaDeCodigos, number> = { cp437: 0, cp850: 2, cp858: 19, windows1252: 16, iso88591: 16 }

const ESC = 0x1b
const GS = 0x1d
const FS = 0x1c

// CP850 (y CP858, que sólo cambia ı por €): lo que no es ASCII y puede salir en un ticket en español.
const CP850: Record<string, number> = {
  á: 0xa0, é: 0x82, í: 0xa1, ó: 0xa2, ú: 0xa3, ü: 0x81, ñ: 0xa4,
  Á: 0xb5, É: 0x90, Í: 0xd6, Ó: 0xe0, Ú: 0xe9, Ü: 0x9a, Ñ: 0xa5,
  '¿': 0xa8, '¡': 0xad, '°': 0xf8, ª: 0xa6, º: 0xa7, '·': 0xfa, '×': 0x9e,
  à: 0x85, è: 0x8a, ì: 0x8d, ò: 0x95, ù: 0x97, ç: 0x87, Ç: 0x80,
  â: 0x83, ê: 0x88, î: 0x8c, ô: 0x93, û: 0x96, ä: 0x84, ë: 0x89, ï: 0x8b, ö: 0x94, Ä: 0x8e, Ö: 0x99,
}
// CP437 tiene las minúsculas en el mismo lugar, pero de las mayúsculas acentuadas sólo É, Ñ, Ü y Ç (las demás van sin
// acento) y no tiene ×.
const CP437: Record<string, number> = {
  ...Object.fromEntries(Object.entries(CP850).filter(([k]) => !'ÁÍÓÚ×'.includes(k))),
  Á: 0x41, Í: 0x49, Ó: 0x4f, Ú: 0x55, '×': 0x78,
}
// Lo que no tiene lugar en ninguna página se cambia por lo más parecido (igual en todas: así el ancho no depende de
// la impresora).
const PARECIDOS: Record<string, string> = {
  '\u00a0': ' ', '\u202f': ' ', '\u2009': ' ', '\u2060': '', '\u200b': '',
  '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u2026': '...', '€': 'EUR',
}

/** Una letra que la página no tiene sale sin su acento: «Ã» es «A». Si ni así, «?». */
const sinAcento = (ch: string) => {
  const c = ch.normalize('NFD').codePointAt(0) ?? 0x3f
  return c >= 0x20 && c < 0x7f ? c : 0x3f
}

/** Un texto en bytes de la página `pagina` (una letra, un byte: el ancho se mide después de esto). */
export function codificar(texto: string, pagina: PaginaDeCodigos = 'cp850'): number[] {
  const out: number[] = []
  for (const ch of texto.normalize('NFC')) {
    const p = PARECIDOS[ch]
    if (p !== undefined) {
      for (const c of p) out.push(c.charCodeAt(0))
      continue
    }
    const c = ch.codePointAt(0) ?? 63
    if (c >= 0x20 && c < 0x7f) out.push(c)
    else if (pagina === 'windows1252' || pagina === 'iso88591') out.push(c >= 0xa0 && c <= 0xff ? c : sinAcento(ch))
    else out.push((pagina === 'cp437' ? CP437 : CP850)[ch] ?? sinAcento(ch))
  }
  return out
}

export const cp850 = (texto: string) => codificar(texto, 'cp850')

/** El ancho en columnas de un texto ya convertido (sin los caracteres que se borran). */
const ancho = (t: string) => cp850(t).length

/** Parte un texto en renglones de hasta `max` columnas, por palabras (las que no caben, a la fuerza; el espacio duro no parte). */
export function partir(texto: string, max: number): string[] {
  const renglones: string[] = []
  let actual = ''
  for (const palabra of texto.split(/[ \t\n]+/).filter(Boolean)) {
    let p = palabra
    while (ancho(p) > max) {
      if (actual) {
        renglones.push(actual)
        actual = ''
      }
      renglones.push(p.slice(0, max))
      p = p.slice(max)
    }
    const junto = actual ? `${actual} ${p}` : p
    if (ancho(junto) <= max) actual = junto
    else {
      renglones.push(actual)
      actual = p
    }
  }
  if (actual) renglones.push(actual)
  return renglones.length ? renglones : ['']
}

/** Un renglón ya acomodado. `der` va pegado a la orilla derecha. */
export type Renglon =
  | { tipo: 'logo' }
  | { tipo: 'qr'; dato: string }
  | { tipo: 'guiones' }
  | { tipo: 'letras'; izq: string; der: string; centrado: boolean; fuerte: boolean; grande: boolean }

/** Pone las partes de un papel en renglones de `columnas` letras. */
function acomodar(partes: readonly Parte[], columnas: number): Renglon[] {
  const r: Renglon[] = []
  const letras = (izq: string, der = '', { centrado = false, fuerte = false, grande = false } = {}) => r.push({ tipo: 'letras', izq, der, centrado, fuerte, grande })
  // El nombre baja de renglón en su propia columna, sin pasar por debajo de la cantidad ni del importe.
  const fila = (margen: string, nombre: string, der: string) =>
    partir(nombre, Math.max(4, columnas - margen.length - ancho(der) - 1)).forEach((p, i) => (i === 0 ? letras(margen + p, der) : letras(' '.repeat(margen.length) + p)))
  // La columna de cantidades mide lo que la más larga, y deja dos espacios.
  const cifras = Math.max(1, ...partes.map((p) => (p.tipo === 'platillo' ? String(p.cant).length : 0)))
  for (const p of partes) {
    if (p.tipo === 'logo' || p.tipo === 'guiones') r.push({ tipo: p.tipo })
    else if (p.tipo === 'qr') r.push({ tipo: 'qr', dato: p.dato })
    else if (p.tipo === 'nombre') {
      // En grande mientras quepa en dos renglones; uno larguísimo va en negrita, para no llenar el papel.
      const enGrande = partir(p.texto, columnas / 2)
      const grande = enGrande.length <= 2
      for (const l of grande ? enGrande : partir(p.texto, columnas)) letras(l, '', { centrado: true, fuerte: true, grande })
    } else if (p.tipo === 'centro') for (const l of partir(p.texto, columnas)) letras(l, '', { centrado: true, fuerte: p.fuerte })
    else if (p.tipo === 'texto') for (const l of partir(p.texto, columnas)) letras(l)
    else if (p.tipo === 'platillo') {
      const margen = `${String(p.cant).padEnd(cifras)}  `
      fila(margen, p.nombre, p.importe)
      for (const uno of p.extras ?? []) for (const l of partir(uno, columnas - margen.length)) letras(' '.repeat(margen.length) + l)
    }
    else if (p.tipo === 'suma') fila('', p.nombre, p.valor)
    else if (p.tipo === 'titulo') for (const l of partir(p.texto, columnas / 2)) letras(l, '', { centrado: true, fuerte: true, grande: true })
    else if (p.tipo === 'pieza') {
      // En grande cabe la mitad de letras: se parte a esa medida para que todos los renglones salgan del mismo tamaño.
      const margen = `${p.cant} `
      partir(p.nombre, columnas / 2 - margen.length).forEach((l, i) => letras((i === 0 ? margen : ' '.repeat(margen.length)) + l, '', { grande: true }))
      if (p.nota) for (const l of partir(p.nota, columnas - margen.length * 2)) letras(' '.repeat(margen.length * 2) + l, '', { fuerte: true })
    }
    else letras(p.nombre, p.valor, { fuerte: true, grande: true })
  }
  return r
}

/** Cuántas filas de puntos van en cada franja de una imagen: con 80 mm son 2.3 KB, que cualquier impresora aguanta. */
const FRANJA = 32
/** Cuánto crece lo grande en el HTML y en la imagen (en la térmica sólo hay doble). */
export const GRANDE = 1.7

/** Un papel ya puesto en renglones: de aquí salen sus bytes y su HTML, y con sus renglones se dibuja su imagen. */
export class Hoja {
  private readonly renglones: readonly Renglon[]
  constructor(
    partes: readonly Parte[],
    readonly o: OpcionesEscpos,
  ) {
    this.renglones = acomodar(partes, o.columnas)
  }
  /** Los renglones tal como salen (para dibujar el papel en una imagen: site/compartir.ts). */
  lineas(): readonly Renglon[] {
    return this.renglones
  }
  /** Los puntos del cabezal: los del perfil o los de las columnas (12 puntos por letra). */
  private get cabezal() {
    return this.o.puntos ?? this.o.columnas * 12
  }

  /** Todo el papel en ESC/POS. Termina avanzando y cortando como dice el perfil (o sólo avanza, si no hay cuchilla). */
  bytes(): Uint8Array {
    const { columnas, pagina } = this.o
    const b: number[] = [ESC, 0x40, FS, 0x2e, ESC, 0x52, 0x00, ESC, 0x74, ESC_T[pagina ?? 'cp850']]
    const imagen = (m: Mapa) => {
      for (let y = 0; y < m.alto; y += FRANJA) {
        const filas = Math.min(FRANJA, m.alto - y)
        b.push(GS, 0x76, 0x30, 0x00, m.bytesPorFila & 0xff, m.bytesPorFila >> 8, filas & 0xff, filas >> 8)
        b.push(...m.puntos.subarray(y * m.bytesPorFila, (y + filas) * m.bytesPorFila))
      }
    }
    const letras = (r: Extract<Renglon, { tipo: 'letras' }>) => {
      // Lo grande va al doble de ancho y de alto; si así no cabe, sólo al doble de alto.
      const doble = r.grande && ancho(r.izq) + (r.der ? 1 + ancho(r.der) : 0) <= Math.floor(columnas / 2)
      const cols = doble ? Math.floor(columnas / 2) : columnas
      if (r.centrado) b.push(ESC, 0x61, 0x01)
      if (r.fuerte) b.push(ESC, 0x45, 0x01)
      if (r.grande) b.push(GS, 0x21, doble ? 0x11 : 0x01)
      b.push(...codificar(r.der ? r.izq + ' '.repeat(Math.max(1, cols - ancho(r.izq) - ancho(r.der))) + r.der : r.izq, pagina), 0x0a)
      if (r.grande) b.push(GS, 0x21, 0x00)
      if (r.fuerte) b.push(ESC, 0x45, 0x00)
      if (r.centrado) b.push(ESC, 0x61, 0x00)
    }
    for (const r of this.renglones) {
      if (r.tipo === 'letras') letras(r)
      else if (r.tipo === 'guiones') b.push(...codificar('-'.repeat(columnas), pagina), 0x0a)
      else if (r.tipo === 'qr') imagen(qrEnPuntos(r.dato, this.cabezal))
      else {
        const logo = logoEnPuntos(this.cabezal)
        if (logo) imagen(logo)
        // Si su nombre ya va en el renglón de abajo, no se repite.
        else if (logoDiceNombre()) letras({ tipo: 'letras', izq: negocio().nombre.trim(), der: '', centrado: true, fuerte: true, grande: true })
      }
    }
    const corte = this.o.corte ?? 'parcial-con-avance'
    if (corte === 'ninguno') b.push(ESC, 0x64, Math.max(4, this.o.avance ?? 4))
    else {
      if (this.o.avance) b.push(ESC, 0x64, this.o.avance)
      b.push(...BYTES_DE_CORTE[corte])
    }
    return new Uint8Array(b)
  }

  /**
   * El mismo papel en HTML de `anchoMm` de ancho (impresoras con controlador de Windows: el puente sólo les manda HTML).
   * Todo viaja dentro: el logo y el QR en trazo y la letra incrustada. En negro puro, que es lo que una térmica tiene.
   */
  html(anchoMm: number, veces = 1): string {
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const mm = (n: number) => `${n.toFixed(2)}mm`
    // Lo que imprime el cabezal, centrado en el rollo: 48 de 58 mm, 72 de 80. Ahí caben justo las `columnas` (una letra
    // mide 0.6 de su tamaño).
    const area = anchoMm < 70 ? (anchoMm * 48) / 58 : anchoMm * 0.9
    const letra = area / (this.o.columnas * 0.6)
    const enPuntos = papelEnPuntos(this.cabezal)
    const una = this.renglones
      .map((r) => {
        if (r.tipo === 'guiones') return '<hr>'
        if (r.tipo === 'logo') {
          const logo = logoEnTrazo()
          if (!logo) return logoDiceNombre() ? `<p class="c f g">${esc(negocio().nombre.trim())}</p>` : ''
          return `<div class="l"${logo.ancho === ANCHO_LOGO ? '' : ` style="width:${mm(anchoMm * logo.ancho)}"`}>${logo.html}</div>`
        }
        if (r.tipo === 'qr') {
          const { lado, d } = qrEnTrazo(r.dato)
          return `<svg class="q" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges" style="width:${mm((lado * cuadroDeQr(r.dato, this.cabezal) * anchoMm) / enPuntos)}"><path d="${d}"/></svg>`
        }
        const clases = [r.centrado && 'c', r.fuerte && 'f', r.grande && 'g'].filter(Boolean).join(' ')
        return `<p${clases ? ` class="${clases}"` : ''}><span>${esc(r.izq)}</span>${r.der ? `<span>${esc(r.der)}</span>` : ''}</p>`
      })
      .join('')
    const filas = veces > 1 ? Array.from({ length: veces }, (_, i) => `<div${i ? ' style="break-before:page"' : ''}>${una}</div>`).join('') : una
    const fuente = letraIncrustada()
    return `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><style>${
      fuente ? `@font-face{font-family:"Geist Mono";src:url(${fuente}) format("woff2");font-weight:100 900}` : ''
    }@page{margin:0;size:${anchoMm}mm auto}body{margin:0;padding:2mm 0;width:${anchoMm}mm;font:${letra.toFixed(2)}mm/1.6 "Geist Mono",ui-monospace,Consolas,monospace;color:#000}p{display:flex;justify-content:space-between;margin:0 auto;width:${mm(area)};white-space:pre}hr{width:${mm(area)};margin:.8em auto;border:0;border-top:.3mm dashed #000}.c{justify-content:center}.f{font-weight:700}.g{font-size:${GRANDE}em;line-height:1.35}.l{width:${mm(anchoMm * ANCHO_LOGO)};margin:0 auto 1em}svg,img{display:block;width:100%;height:auto}.q{margin:1em auto .8em}</style></head><body>${filas}</body></html>`
  }
}

/** Los bytes en base64, a trozos (un `apply` con todo el ticket revienta la pila en algunos teléfonos). */
export function aBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** El ticket de un cobro. */
export const hojaDeTicket = (t: DatosTicket, o: OpcionesEscpos, { copia = false } = {}) => new Hoja(partesDeTicket(t, { copia }), o)

/** El papel de un ticket para `trabajoNuevo`: el original y la copia que la app guarda para reimprimir sin internet. */
export const papelesDeTicket = (t: DatosTicket) => ({
  papel: (o: OpcionesEscpos) => hojaDeTicket(t, o),
  copia: { titulo: `Ticket ${t.folio}`, papel: (o: OpcionesEscpos) => hojaDeTicket(t, o, { copia: true }) },
})

/** El corte de caja. */
export const hojaDeCorte = (c: DatosCorte, o: OpcionesEscpos) => new Hoja(partesDeCorte(c), o)

/** La hoja de prueba: una regla para elegir las columnas y una línea con acentos. */
export const hojaDePrueba = (o: OpcionesEscpos) => new Hoja(partesDePrueba(o.columnas, fechaDePapel()), o)
