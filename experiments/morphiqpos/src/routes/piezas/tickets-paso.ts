import { flushSync } from 'react-dom'

import { cedeAlDedo, yaEnSuLugar } from '~/site/paso'
import { seMueve } from '~/site/prefs'

// EN EL TELÉFONO NO CABEN JUNTOS: el renglón que se toca crece hasta ser su ticket, y al volver el ticket se guarda en su
// renglón. Donde el navegador no sabe hacerlo, o en calma, sólo cambia.

type Vista = { finished: Promise<void>; ready: Promise<void>; skipTransition: () => void }
type ConVista = Document & { startViewTransition?: (cambio: () => void) => Vista }
const NOMBRE = 'view-transition-name'
const renglon = (id: string) => document.querySelector<HTMLElement>(`.ve-venta[data-venta="${CSS.escape(id)}"]`)
const ticket = () => document.querySelector<HTMLElement>('.ve-ticket')

/** `abre`: del renglón a su ticket. `alto`: dónde queda la página después. */
export function convertir(id: string, abre: boolean, aplicar: () => void, alto: number) {
  const cambia = () => {
    flushSync(aplicar)
    scrollTo(0, alto)
    // El ticket ya llega con este viaje: ni él ni lo de adentro entran además por su cuenta.
    yaEnSuLugar(document.querySelector('.ve-derecha'))
  }
  const doc = document as ConVista
  if (!doc.startViewTransition || !seMueve()) return cambia()
  const raiz = document.documentElement
  const de = abre ? renglon(id) : ticket()
  de?.style.setProperty(NOMBRE, 've-papel')
  raiz.setAttribute('data-ve-pasa', abre ? 'abre' : 'vuelve')
  let a: HTMLElement | null = null
  const vista = doc.startViewTransition(() => {
    cambia()
    de?.style.removeProperty(NOMBRE)
    a = abre ? ticket() : renglon(id)
    a?.style.setProperty(NOMBRE, 've-papel')
  })
  cedeAlDedo(vista)
  // Si el navegador se la salta, el cambio ya quedó hecho.
  vista.ready.catch(() => {})
  vista.finished
    .catch(() => {})
    .finally(() => {
      a?.style.removeProperty(NOMBRE)
      raiz.removeAttribute('data-ve-pasa')
    })
}
