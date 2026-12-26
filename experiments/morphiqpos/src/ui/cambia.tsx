import { useLayoutEffect, useRef, useState, type ComponentProps, type RefObject } from 'react'

import { seMueve } from '~/site/prefs'
import { rutaActual } from '~/site/router'
import { RESORTES, resorteCss } from '~/tokens'

// CAMBIAR DE OPCIÓN SIN CORTAR. Lo que se quita no desaparece de un cuadro a otro: su nodo regresa un instante, fuera del flujo y
// donde estaba, y se va mientras lo nuevo llega encima, que ya se puede tocar. Y lo que se queda, si quedó en otro lugar, llega
// deslizándose. Cómo se ve cada cosa está en styles/partes/cambia.css.
//
// · `Tarjeta` y `Suelta` (ui/tarjeta.tsx), o cualquier bloque que las lleve adentro, ya lo hacen solas. `Segmentado` avisa de
//   qué lado llega lo nuevo.
// · Un texto o una cifra que cambia en su sitio: `<span key={texto} className="a-cambia">{texto}</span>`.
// · Un bloque sin tarjetas que cede su lugar: `<Cambia key={pestana}>…</Cambia>`, en vez de un `<div key={pestana}>`.
// · Si lo que se toca no es un `Segmentado`, `antesDeCambiar(lado)` antes de cambiar.
//
// Si se fue la pantalla entera no hace nada: de eso se encarga el paso (site/paso.ts). Tampoco si la pieza ya se había ido con su
// propia salida, o si la recoge su lista (ui/estirar.ts).

const FIRME = resorteCss(RESORTES.firme)
const secciones = new Map<HTMLElement, Animation | undefined>()
/** El último cambio: de qué lado, y dónde se veía cada cosa justo antes. */
let cambio = { lado: 0, hasta: 0, estaban: new Map<Element, DOMRect>() }
const reciente = () => performance.now() < cambio.hasta
const lado = () => (reciente() ? cambio.lado : 0)
/** Donde alguien acaba de ceder su lugar: lo que llega ahí es su relevo. */
const ceden = new Set<Element>()
/** Lo que llegó en este cambio. */
const llegan = new Set<HTMLElement>()

/** Una sección y los bloques que la llevan, hasta la pantalla. */
function linea(nodo: HTMLElement) {
  const suya: HTMLElement[] = []
  for (let n: HTMLElement | null = nodo; n && n.tagName !== 'MAIN' && n !== document.body; n = n.parentElement) suya.push(n)
  return suya
}

/** Lo que se queda y quedó en otro lugar, llega desde donde se veía. */
function acomoda() {
  if (!seMueve()) return
  const mueven = new Map<HTMLElement, { x: number; y: number }>()
  for (const [nodo, viaje] of secciones) {
    const estaba = cambio.estaban.get(nodo)
    if (!estaba || !nodo.isConnected) continue
    viaje?.cancel()
    const r = nodo.getBoundingClientRect()
    mueven.set(nodo, { x: estaba.left - r.left, y: estaba.top - r.top })
  }
  for (const [nodo, total] of mueven) {
    // La que va dentro de otra ya viaja con ella: sólo pone lo que le falta.
    const lleva = mueven.get(linea(nodo).slice(1).find((n) => mueven.has(n))!)
    const [x, y] = [total.x - (lleva?.x ?? 0), total.y - (lleva?.y ?? 0)]
    if (Math.abs(x) + Math.abs(y) > 1) secciones.set(nodo, nodo.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: FIRME.ms, easing: FIRME.curva }))
  }
}

/** Se va a cambiar de opción. `lado`: 1 hacia adelante, −1 hacia atrás, 0 en su lugar. Va antes de cambiar. */
export function antesDeCambiar(lado = 0) {
  const estaban = new Map<Element, DOMRect>()
  for (const nodo of secciones.keys()) for (const n of linea(nodo)) if (!estaban.has(n)) estaban.set(n, n.getBoundingClientRect())
  cambio = { lado: Math.sign(lado), hasta: performance.now() + 150, estaban }
  requestAnimationFrame(acomoda)
}

/** Fuera del flujo, sin poderse tocar y sin que lo lea nadie; al terminar su salida (cambia.css) se quita. */
function seVa(nodo: HTMLElement, padre: Element, haciaDonde: number, donde: (a: DOMRect) => { x: number; y: number }) {
  nodo.setAttribute('data-se-fue', '')
  nodo.setAttribute('aria-hidden', 'true')
  nodo.setAttribute('inert', '')
  nodo.removeAttribute('id')
  nodo.style.setProperty('--lado', String(haciaDonde))
  Object.assign(nodo.style, { position: 'absolute', inset: '0 auto auto 0', gridArea: 'auto', margin: '0', animation: 'none' })
  padre.append(nodo)
  const { x, y } = donde(nodo.getBoundingClientRect())
  Object.assign(nodo.style, { left: `${x}px`, top: `${y}px`, animation: '' })
  const quita = () => nodo.remove()
  Promise.all(nodo.getAnimations().map((a) => a.finished)).then(quita, quita)
}

const seVe = (nodo: HTMLElement) => (nodo.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true) && [nodo, nodo.firstElementChild].every((x) => !x || Number(getComputedStyle(x).opacity) > 0.05)

const tarjetasDe = (nodo: HTMLElement) => [nodo, ...nodo.querySelectorAll<HTMLElement>('.a-hueco')].filter((x) => x.classList.contains('a-hueco'))
/** Dos cajas en el mismo sitio y casi de la misma talla. */
export const encimadas = (a: DOMRect, b: DOMRect) => Math.abs(a.left - b.left) + Math.abs(a.top - b.top) < 4 && Math.abs(a.width - b.width) + Math.abs(a.height - b.height) < 40
/** La tarjeta que llega justo donde había otra no vuelve a entrar: es el mismo vidrio y sólo cambia lo que trae. */
function relevaTarjetas(vieja: HTMLElement, nuevas: readonly HTMLElement[]) {
  const estaban = tarjetasDe(vieja).map((x) => x.getBoundingClientRect())
  if (!estaban.length) return
  const van = nuevas.flatMap(tarjetasDe).filter((x) => {
    const r = x.getBoundingClientRect()
    return estaban.some((e) => encimadas(e, r))
  })
  for (const x of van) x.setAttribute('data-releva', '')
}

/** Los dos empiezan a moverse cuando ya hay un cuadro pintado: armar lo nuevo detiene la página, y si no, la salida se acaba sin verse. */
function esperaUnCuadro(piezas: readonly HTMLElement[]) {
  for (const x of piezas) x.setAttribute('data-espera', '')
  requestAnimationFrame(() => requestAnimationFrame(() => piezas.forEach((x) => x.removeAttribute('data-espera'))))
}

/** React avisa que la va a quitar: se toma nota de dónde está. Cuando ya la quitó, y antes de pintar, vuelve para irse. */
function despide(nodo: HTMLElement) {
  if (document.visibilityState !== 'visible' || !seVe(nodo)) return
  const suya = linea(nodo)
  const tope = suya.at(-1)!.parentElement
  if (!tope) return
  const estaban = suya.map((n) => (reciente() && cambio.estaban.get(n)) || n.getBoundingClientRect())
  const corridos = suya.map((n) => n.scrollTop)
  // La talla puede venir de lo que la lleva (una palabra enorme se achica para caber): se queda con la suya.
  const { fontSize, letterSpacing } = getComputedStyle(nodo)
  const haciaDonde = lado()
  for (const n of suya) if (n.parentElement) ceden.add(n.parentElement)
  queueMicrotask(() => {
    const nuevas = [...llegan]
    ceden.clear()
    llegan.clear()
    // Lo que de veras se quitó: ella, o el bloque que la llevaba.
    const k = suya.findIndex((n) => !n.parentElement)
    const quitado = suya[k], padre = suya[k + 1] ?? tope, r = estaban[k]
    if (!quitado || !padre.isConnected || r.width < 1 || r.bottom < 0 || r.top > innerHeight) return
    Object.assign(quitado.style, { width: `${r.width}px`, height: `${r.height}px` })
    if (quitado === nodo) Object.assign(nodo.style, { fontSize, letterSpacing })
    seVa(quitado, padre, haciaDonde, (a) => ({ x: r.left - a.left, y: r.top - a.top }))
    if (corridos[k]) quitado.scrollTop = corridos[k]
    relevaTarjetas(quitado, nuevas)
    esperaUnCuadro([quitado, ...nuevas])
  })
}

/** Una sección de la pantalla: al irse no se corta y, si se queda, no brinca. */
export function useSeccion(ref: RefObject<HTMLElement | null>) {
  const [en] = useState(rutaActual)
  useLayoutEffect(() => {
    const nodo = ref.current!
    secciones.set(nodo, undefined)
    if (reciente() || ceden.has(nodo.parentElement!)) {
      nodo.setAttribute('data-nueva', lado() ? 'de-lado' : '')
      nodo.style.setProperty('--lado', String(lado()))
      llegan.add(nodo)
    }
    return () => {
      secciones.delete(nodo)
      if (rutaActual() === en) despide(nodo)
    }
  }, [en, ref])
}

/** Un bloque que cede su lugar a otro: con otra `key`, el de antes se va y éste llega. «solo»: lo que llega ya trae su entrada. */
export function Cambia({ como = 'funde', ...de }: Omit<ComponentProps<'div'>, 'ref'> & { como?: 'funde' | 'papel' | 'solo' }) {
  const ref = useRef<HTMLDivElement>(null)
  useSeccion(ref)
  return <div {...de} ref={ref} data-cambia={como} />
}

const esTexto = (n: Node): n is HTMLElement => n instanceof HTMLElement && n.classList.contains('a-cambia') && !n.hasAttribute('data-se-fue')
const alCentro = (e: Element) => {
  const { textAlign, justifyContent, justifyItems } = getComputedStyle(e)
  return [textAlign, justifyContent, justifyItems].includes('center')
}

/** Los textos con `a-cambia`: el de antes se va desde el lugar del que llega. Uno para todo el POS (pages/app.tsx). */
export function instalarCambia() {
  new MutationObserver((mudanzas) => {
    if (document.visibilityState !== 'visible') return
    const van = new Map<Node, HTMLElement>(), llegan = new Map<Node, HTMLElement>()
    for (const { target, removedNodes, addedNodes } of mudanzas) {
      for (const n of removedNodes) if (esTexto(n) && !n.isConnected) van.set(target, n)
      for (const n of addedNodes) if (esTexto(n) && n.isConnected) llegan.set(target, n)
    }
    for (const [donde, viejo] of van) {
      const nuevo = llegan.get(donde)
      const r = nuevo?.getBoundingClientRect()
      if (!r?.width || !(donde instanceof Element)) continue
      const centro = alCentro(donde)
      Object.assign(viejo.style, { width: 'max-content', maxWidth: `${donde.clientWidth}px` })
      seVa(viejo, donde, 0, (a) => ({ x: r.left - a.left + (centro ? (r.width - a.width) / 2 : 0), y: r.top - a.top }))
    }
  }).observe(document.body, { childList: true, subtree: true })
}
