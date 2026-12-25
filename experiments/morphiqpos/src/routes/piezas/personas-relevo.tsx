import { useLayoutEffect, useRef, type HTMLAttributes, type ReactNode } from 'react'

import { seMueve } from '~/site/prefs'

// EL RELEVO: en Personas nada aparece ni desaparece de golpe. Lo que se quita deja su imagen un momento y se va mientras llega lo
// nuevo; lo que cambia de alto o de lugar se recorre. La imagen vive en el `[data-relevo]` más cercano y no se puede tocar.

const SE_VA = 240
const SE_ACOMODA: KeyframeAnimationOptions = { duration: 340, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
/** Lo que sólo le sirve a la pieza de verdad. */
const NO_VAN = ['id', 'data-construye']

/** Lo que ya se está yendo en este cambio: lo de adentro no deja otra imagen. */
const seVan = new Set<Element>()
const marca = (el: Element) => {
  seVan.add(el)
  // Hasta después de que React pinte el cambio.
  setTimeout(() => seVan.delete(el))
}

/** `corre`: cuánto se va a mover la página al mismo tiempo. */
export function dejaImagen(el: HTMLElement, corre = 0) {
  const casa = el.parentElement?.closest<HTMLElement>('[data-relevo]')
  if (!casa || !seMueve() || [...seVan].some((x) => x.contains(el))) return
  const r = el.getBoundingClientRect()
  if (!r.width || !r.height) return
  marca(el)
  const c = casa.getBoundingClientRect()
  const imagen = el.cloneNode(true) as HTMLElement
  const lienzos = imagen.querySelectorAll('canvas')
  el.querySelectorAll('canvas').forEach((de, i) => {
    // Lo de tres dimensiones sólo se deja copiar recién dibujado.
    de.dispatchEvent(new Event('retrato'))
    if (de.width && de.height) lienzos[i].getContext('2d')?.drawImage(de, 0, 0)
  })
  for (const x of [imagen, ...imagen.querySelectorAll('*')]) for (const a of NO_VAN) x.removeAttribute(a)
  imagen.inert = true
  imagen.setAttribute('aria-hidden', 'true')
  imagen.setAttribute('data-imagen', '')
  // Los vidrios de alrededor no la retratan: se quedarían con ella adentro.
  imagen.setAttribute('data-glass-skip', '')
  Object.assign(imagen.style, {
    position: 'absolute',
    inset: 'auto',
    left: `${r.left - c.left}px`,
    top: `${r.top - c.top + corre}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    maxHeight: 'none',
    margin: '0',
    gridArea: 'auto',
    placeSelf: 'start',
    zIndex: '2',
    pointerEvents: 'none',
  })
  imagen.style.setProperty('display', getComputedStyle(el).display, 'important')
  // Con `data-queda` se queda debajo hasta que lo nuevo la tapa: es la misma pieza con otra cosa escrita.
  const queda = el.hasAttribute('data-queda')
  if (queda) {
    imagen.style.zIndex = 'auto'
    casa.prepend(imagen)
  } else casa.append(imagen)
  const va = imagen.animate(queda ? [{ opacity: 1 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0, transform: 'translate3d(0, -8px, 0)' }], { duration: SE_VA, easing: 'ease-out', fill: 'forwards' })
  va.onfinish = va.oncancel = () => imagen.remove()
}

const LLEGA: KeyframeAnimationOptions = { duration: 300, easing: SE_ACOMODA.easing }
const YA_ESTA = 'ya'
/** Lo que se pone y se quita: llega, y al irse deja su imagen. */
export function useRelevo<E extends HTMLElement>() {
  const pieza = useRef<E>(null)
  useLayoutEffect(() => {
    const el = pieza.current
    if (!el) return
    // Lo que viene con la pantalla entra con ella.
    if (seMueve() && el.closest(`[data-relevo='${YA_ESTA}']`)) el.animate([el.hasAttribute('data-queda') ? { opacity: 0 } : { opacity: 0, transform: 'translate3d(0, 10px, 0)' }, {}], LLEGA)
    return () => dejaImagen(el)
  }, [])
  return pieza
}

/** La pantalla entera: con ella, y al salir de ella, lo de adentro no hace nada por su cuenta. */
export function useCasa() {
  const casa = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = casa.current
    if (!el) return
    el.dataset.relevo = YA_ESTA
    return () => marca(el)
  }, [])
  return casa
}

/** Se le da `key`: cuando cambia, lo de antes se va y esto llega. */
export function Relevo({ en: Caja = 'div', ...resto }: { en?: 'div' | 'span' | 'small' } & HTMLAttributes<HTMLElement>) {
  const pieza = useRelevo<HTMLDivElement>()
  return <Caja ref={pieza} {...resto} />
}

const NADA = { ancho: 0, alto: 0, donde: new Map<Element, number>() }
const comoEsta = (el: HTMLElement) => ({ ancho: el.offsetWidth, alto: el.offsetHeight, donde: new Map([...el.children].map((x) => [x, (x as HTMLElement).offsetTop])) })

/** Lo de adentro crece, se encoge y cambia de lugar sin brincar. */
export function Acomoda({ en: Caja = 'div', className, etiqueta, children }: { en?: 'div' | 'ul'; className?: string; etiqueta?: string; children: ReactNode }) {
  const caja = useRef<HTMLElement>(null)
  const era = useRef(NADA)
  const creciendo = useRef<Animation | null>(null)
  // Lo de adentro también crece por su cuenta y la ventana cambia: siempre se sabe cómo está ahora.
  useLayoutEffect(() => {
    const el = caja.current
    if (!el) return
    const mira = new ResizeObserver(() => {
      if (creciendo.current?.playState !== 'running') era.current = comoEsta(el)
    })
    mira.observe(el)
    return () => mira.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = caja.current
    if (!el) return
    const antes = era.current
    const desde = creciendo.current?.playState === 'running' ? el.offsetHeight : antes.alto
    creciendo.current?.cancel()
    const { ancho, alto, donde } = (era.current = comoEsta(el))
    // Recién llegado, escondido, o la ventana cambió de tamaño: no hay de dónde venir.
    if (!antes.ancho || antes.ancho !== ancho || !seMueve()) return
    if (Math.abs(alto - desde) > 1) creciendo.current = el.animate([{ height: `${desde}px`, overflow: 'clip' }, { height: `${alto}px`, overflow: 'clip' }], SE_ACOMODA)
    for (const [x, y] of donde) {
      const estaba = antes.donde.get(x)
      if (estaba !== undefined && estaba !== y) x.animate([{ transform: `translateY(${estaba - y}px)` }, { transform: 'none' }], SE_ACOMODA)
    }
  })
  return (
    <Caja ref={caja as never} className={className} aria-label={etiqueta}>
      {children}
    </Caja>
  )
}
