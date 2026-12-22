import type { Hoja } from '~/ui/escpos'

import { imagenDeHoja } from './compartir'
import { puente } from './puente'

// Un papel en PDF, del ancho de su rollo y del alto que mida: una página con el papel dibujado, igual al que se imprime.
// El PDF se escribe a mano porque es una sola imagen: cinco objetos y su tabla.

const PUNTOS_POR_MM = 72 / 25.4
const texto = new TextEncoder()

/** Una página de `anchoMm` con una imagen JPEG de `ancho` × `alto` puntos. */
export function pdfDeImagen(jpeg: Uint8Array, ancho: number, alto: number, anchoMm: number): Blob {
  const w = anchoMm * PUNTOS_POR_MM
  const h = (w * alto) / ancho
  const n = (x: number) => x.toFixed(2)
  const dibujo = `q ${n(w)} 0 0 ${n(h)} 0 0 cm /P Do Q`
  const partes: Uint8Array[] = []
  const lugares: number[] = []
  let largo = 0
  const pon = (x: string | Uint8Array) => {
    const b = typeof x === 'string' ? texto.encode(x) : x
    partes.push(b)
    largo += b.length
  }
  const objeto = (cuerpo: () => void) => {
    lugares.push(largo)
    pon(`${lugares.length} 0 obj\n`)
    cuerpo()
    pon('\nendobj\n')
  }
  pon('%PDF-1.4\n')
  objeto(() => pon('<< /Type /Catalog /Pages 2 0 R >>'))
  objeto(() => pon('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'))
  objeto(() => pon(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(w)} ${n(h)}] /Resources << /XObject << /P 4 0 R >> >> /Contents 5 0 R >>`))
  objeto(() => {
    pon(`<< /Type /XObject /Subtype /Image /Width ${ancho} /Height ${alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`)
    pon(jpeg)
    pon('\nendstream')
  })
  objeto(() => pon(`<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`))
  const tabla = largo
  pon(`xref\n0 ${lugares.length + 1}\n0000000000 65535 f \n${lugares.map((l) => `${String(l).padStart(10, '0')} 00000 n \n`).join('')}`)
  pon(`trailer\n<< /Size ${lugares.length + 1} /Root 1 0 R >>\nstartxref\n${tabla}\n%%EOF\n`)
  return new Blob(partes as BlobPart[], { type: 'application/pdf' })
}

/** Dentro de la app de Windows o de Android no hay a dónde bajar un archivo: ahí no se ofrece. */
export const sePuedeGuardarPdf = () => !puente()

/** Guarda el papel en PDF. `false` si este aparato no lo pudo dibujar. */
export async function guardarPdf(hoja: Hoja, anchoMm: number, nombre: string): Promise<boolean> {
  const imagen = await imagenDeHoja(hoja, { recta: true })
  if (!imagen) return false
  const mapa = await createImageBitmap(imagen)
  const pdf = pdfDeImagen(new Uint8Array(await imagen.arrayBuffer()), mapa.width, mapa.height, anchoMm)
  mapa.close()
  const url = URL.createObjectURL(pdf)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `${nombre}.pdf`
  enlace.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return true
}
