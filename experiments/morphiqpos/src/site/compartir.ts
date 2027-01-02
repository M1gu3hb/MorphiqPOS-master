import { logoDiceNombre, negocio } from '~/data/negocio'
import { mesaDelPapel } from '~/data/papel'
import { mxn } from '~/data/restaurante'
import { GRANDE, hojaDeTicket, type Hoja } from '~/ui/escpos'
import { ANCHO_QR, logoEnDibujo, qrEnTrazo, traerImagenes } from '~/ui/imagenes-papel'
import { partesDeTicket, type DatosTicket } from '~/ui/papeles'

// Compartir el ticket con la hoja de compartir del sistema (`navigator.share`): WhatsApp, mensajes, correo… Donde se
// pueden compartir archivos va el ticket como imagen (el mismo papel que sale de la térmica, dibujado en un PNG) con un
// texto corto; donde sólo texto, el texto con las líneas. Lo elige la persona en su teléfono: aquí no hay números.

export type Compartido = 'compartido' | 'cancelado' | 'no'

/** El ticket en un mensaje: lo mismo que el papel, sin columnas (en un chat no hay letra de ancho fijo) ni imágenes. */
export function textoDeTicket(t: DatosTicket): string {
  return partesDeTicket(t)
    .flatMap((p) => {
      if (p.tipo === 'logo') return logoDiceNombre() ? [negocio().nombre.trim()] : []
      if (p.tipo === 'guiones') return ['']
      if (p.tipo === 'platillo') return [`${p.cant} ${p.nombre}: $${p.importe}`, ...(p.extras ?? []).map((uno) => `  ${uno}`)]
      if (p.tipo === 'suma' || p.tipo === 'total') return [`${p.nombre}: ${p.valor}`]
      if (p.tipo === 'pieza') return [`${p.cant} ${p.nombre}`, ...(p.nota ? [p.nota] : [])]
      if (p.tipo === 'qr') return t.tarjeta ? [t.tarjeta] : []
      return [p.texto]
    })
    .join('\n')
}

/** El ancho del papel en la imagen y lo que deja a los lados, en px (el PNG sale al doble). */
const ANCHO = 600
const MARGEN = 42
const ESCALA = 2
const PAPEL = '#ffffff'
const TINTA = '#141418'
/** La orilla de abajo, cortada en dientes como la deja la cuchilla de una térmica. */
const DIENTE = { ancho: 12, alto: 8 }

/** El papel dibujado, con las medidas del de la pantalla: una sola tinta sobre papel blanco, en Geist Mono. */
export async function imagenDeHoja(hoja: Hoja, { recta = false } = {}): Promise<Blob | null> {
  const letra = (ANCHO - MARGEN * 2) / (hoja.o.columnas * 0.6)
  const fuente = (peso: number, px: number) => `${peso} ${px}px "Geist Mono", ui-monospace, monospace`
  await Promise.all([traerImagenes(), ...[400, 700].map((peso) => document.fonts.load(fuente(peso, letra)).catch(() => []))])
  const lienzo = document.createElement('canvas')
  const ctx = lienzo.getContext('2d')
  if (!ctx) return null
  const logo = logoEnDibujo()
  const lineas = hoja.lineas()

  /** Recorre el papel de arriba abajo y dice cuánto mide. La primera vez sólo mide; la segunda dibuja. */
  const recorrer = (dibuja: boolean) => {
    let y = letra * 2.1
    lineas.forEach((r, i) => {
      if (r.tipo === 'guiones') {
        y += letra
        if (dibuja) {
          ctx.lineWidth = letra * 0.11
          ctx.setLineDash([letra * 0.215, letra * 0.142])
          ctx.beginPath()
          ctx.moveTo(MARGEN, y)
          ctx.lineTo(ANCHO - MARGEN, y)
          ctx.stroke()
        }
        y += letra
        return
      }
      if (r.tipo === 'logo' && logo) {
        const w = ANCHO * logo.ancho
        const h = (w * logo.img.naturalHeight) / logo.img.naturalWidth
        if (dibuja) ctx.drawImage(logo.img, (ANCHO - w) / 2, y, w, h)
        y += h + letra
        return
      }
      if (r.tipo === 'qr') {
        const { lado, d } = qrEnTrazo(r.dato)
        // Cada cuadro mide puntos enteros del PNG: así salen parejos.
        const cuadro = Math.round((ANCHO * ANCHO_QR * ESCALA) / lado) / ESCALA
        y += letra * 0.15
        if (dibuja) {
          ctx.save()
          ctx.translate(Math.round((ANCHO - cuadro * lado) / 2), Math.round(y))
          ctx.scale(cuadro, cuadro)
          ctx.fill(new Path2D(d))
          ctx.restore()
        }
        y += cuadro * lado + letra * 0.8
        return
      }
      if (r.tipo === 'logo' && !logoDiceNombre()) return
      // Lo que queda son letras (y el nombre, si el logo no llegó).
      const t = r.tipo === 'letras' ? r : { izq: negocio().nombre.trim(), der: '', centrado: true, fuerte: true, grande: true }
      const px = letra * (t.grande ? GRANDE : t.centrado ? 0.93 : 1)
      const alto = letra * (t.grande ? GRANDE * 1.3 : t.centrado ? 1.45 : 1.65)
      // El total se separa un poco de las sumas.
      if (t.grande && i > 0) y += letra * 0.5
      if (dibuja) {
        ctx.font = fuente(t.fuerte ? 700 : 400, px)
        const base = y + alto / 2 + px * 0.34
        ctx.textAlign = t.centrado ? 'center' : 'left'
        ctx.fillText(t.izq, t.centrado ? ANCHO / 2 : MARGEN, base)
        if (t.der) {
          ctx.textAlign = 'right'
          ctx.fillText(t.der, ANCHO - MARGEN, base)
        }
      }
      y += alto
    })
    return y + letra * 2.1 + DIENTE.alto
  }

  const alto = Math.ceil(recorrer(false))
  lienzo.width = ANCHO * ESCALA
  lienzo.height = alto * ESCALA
  ctx.scale(ESCALA, ESCALA)
  ctx.fillStyle = PAPEL
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(ANCHO, 0)
  if (recta) {
    ctx.lineTo(ANCHO, alto)
    ctx.lineTo(0, alto)
  } else for (let x = ANCHO; x > 0; x -= DIENTE.ancho) {
    ctx.lineTo(x - DIENTE.ancho / 2, alto)
    ctx.lineTo(x - DIENTE.ancho, alto - DIENTE.alto)
  }
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = TINTA
  ctx.strokeStyle = TINTA
  recorrer(true)
  return new Promise((listo) => lienzo.toBlob(listo, recta ? 'image/jpeg' : 'image/png', 0.94))
}

/**
 * Lo que se comparte de un ticket: la imagen (donde se pueden compartir archivos) y el texto. Se prepara antes del
 * toque, al aparecer el botón: la hoja de compartir sólo se abre dentro del toque, y Safari no espera a que se dibuje.
 */
export async function ticketParaCompartir(t: DatosTicket): Promise<ShareData> {
  const titulo = `Ticket ${t.folio}`
  const soloTexto: ShareData = { title: titulo, text: textoDeTicket(t) }
  try {
    const imagen = await imagenDeHoja(hojaDeTicket(t, { columnas: 32 }))
    if (!imagen) return soloTexto
    const archivo = new File([imagen], `ticket-${t.folio}.png`, { type: 'image/png' })
    // Con la imagen va sólo el saludo: las líneas ya se ven en el papel.
    return navigator.canShare?.({ files: [archivo] }) ? { title: titulo, text: `${titulo} · ${mesaDelPapel(t)} · ${mxn(t.total)}`, files: [archivo] } : soloTexto
  } catch {
    return soloTexto
  }
}

/** Abre la hoja de compartir (dentro de un toque). `no`: este aparato no comparte o no se pudo. */
export async function compartir(datos: ShareData): Promise<Compartido> {
  if (typeof navigator.share !== 'function') return 'no'
  try {
    await navigator.share(datos)
    return 'compartido'
  } catch (e) {
    return e && typeof e === 'object' && 'name' in e && (e as { name: string }).name === 'AbortError' ? 'cancelado' : 'no'
  }
}

export const sePuedeCompartir = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function'
