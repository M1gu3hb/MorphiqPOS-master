// MANDAR HOJAS A LA IMPRESORA DE PAPEL. Se imprimen desde la misma página: así también sale en iPhone y iPad, donde imprimir
// un marco aparte imprime la pantalla. Las hojas se pintan una por una, para no llenar la memoria del teléfono.

export type Hoja = (lienzo: HTMLCanvasElement) => void
const LUGAR = 'hojas-de-imprimir'
/** Lo más que se espera a que se cierre la ventana de impresión: hay teléfonos que no avisan. */
const PACIENCIA = 4000

let pendiente: (() => void) | null = null
const estilo = (acostada: boolean) => `#${LUGAR}{display:none}@media print{@page{size:letter ${acostada ? 'landscape' : 'portrait'};margin:0}html,body{margin:0!important;padding:0!important;background:#fff!important}body>*:not(#${LUGAR}){display:none!important}#${LUGAR}{display:block!important}#${LUGAR} img{display:block;width:${acostada ? '27.9cm' : '21.59cm'};height:${acostada ? '21.55cm' : '27.9cm'};break-after:page}#${LUGAR} img:last-child{break-after:auto}}`

const enBlob = (l: HTMLCanvasElement) => new Promise<Blob>((si, no) => l.toBlob((b) => (b ? si(b) : no(new Error('No se pudo preparar la hoja'))), 'image/png'))

export async function imprimeHojas(hojas: readonly Hoja[], acostada: boolean): Promise<void> {
  pendiente?.()
  const lienzo = document.createElement('canvas')
  const caja = document.createElement('div')
  const css = document.createElement('style')
  const direcciones: string[] = []
  caja.id = LUGAR
  caja.setAttribute('aria-hidden', 'true')
  css.textContent = estilo(acostada)
  // Se quita al mandar otra cosa: el iPhone sigue leyendo la página después de contestar.
  pendiente = () => {
    caja.remove()
    css.remove()
    direcciones.forEach((d) => URL.revokeObjectURL(d))
    pendiente = null
  }
  try {
    for (const pinta of hojas) {
      pinta(lienzo)
      const d = URL.createObjectURL(await enBlob(lienzo))
      direcciones.push(d)
      const i = new Image()
      i.src = d
      await i.decode()
      caja.append(i)
    }
    lienzo.width = lienzo.height = 0
    document.head.append(css)
    document.body.append(caja)
    const cerro = new Promise<void>((si) => addEventListener('afterprint', () => si(), { once: true }))
    window.print()
    await Promise.race([cerro, new Promise((si) => setTimeout(si, PACIENCIA))])
  } catch (e) {
    pendiente?.()
    throw e
  }
}
