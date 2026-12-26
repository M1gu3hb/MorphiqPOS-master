import { enPaso, yaLlego } from './por-llegar'
import type { Sentido } from './sentido'

// EL PASO DE UNA PANTALLA A OTRA. La que se va no se quita hasta que la que llega ya se puede ver: el navegador guarda cómo se
// veía (una transición de vista), se pone la nueva y las dos se cruzan. De la nueva no se hace foto: está viva desde el primer
// cuadro, debajo de la que se va, y ya se puede tocar. Lo único que viaja de una a otra es el título.
//
// Cómo se mueve cada sentido lo dice styles/partes/paso.css. Donde el navegador no sabe hacerlo, site/router.tsx usa lo de antes.

type Vista = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void>; skipTransition: () => void }
type ConVista = Document & { startViewTransition?: (cambia: () => Promise<void>) => Vista }

export const sabePasar = () => typeof (document as ConVista).startViewTransition === 'function'

/** Lo más que se espera al 3D de la que llega, con la foto de la anterior todavía puesta. */
const TOPE_3D = 140
/** Lo que flota encima de la pantalla: la que se va pasa por debajo, igual que cuando estaba viva. */
const ENCIMA = '.a-nav-vidrio, .a-panel, .a-avisos-pila > *'

type Paso = {
  sentido: Sentido
  /** Lo que se tocó: al entrar, la pantalla se abre desde ahí. */
  desde?: Element | null
  /** La tarjeta que es la puerta de la que llega: se abre hacia ella. */
  puerta?: HTMLElement | null
  /** Había una hoja abierta: se va con todo lo demás. */
  conHoja?: boolean
  /** Pone la pantalla nueva. */
  cambia: () => void
}

/** Para entonces ya acabó de entrar hasta la última pieza. */
const LLEGAR = 2500

let vigente = 0
let porOlvidar = 0
let marcadas: [Element, string][] = []
/** El cruce que va corriendo. */
let cruce: Vista | null = null

/** El dedo manda: mientras dura un cruce el navegador no deja deslizar lo que llegó, así que al tocarlo se acaba. */
let seVe: Pick<Vista, 'finished' | 'skipTransition'> | null = null
export function cedeAlDedo(v: Pick<Vista, 'finished' | 'skipTransition'>) {
  seVe = v
  const ya = () => void (seVe === v && (seVe = null))
  v.finished.then(ya, ya)
}
if (typeof document !== 'undefined') for (const cual of ['touchstart', 'wheel']) document.addEventListener?.(cual, () => seVe?.skipTransition(), { capture: true, passive: true })

const raiz = () => document.documentElement
const marca = (e: Element | null | undefined, cual: string) => {
  if (!e) return
  e.setAttribute(cual, '')
  marcadas.push([e, cual])
}
const desmarca = () => {
  for (const [e, cual] of marcadas) e.removeAttribute(cual)
  marcadas = []
}

/** El título de la pantalla, si está a la vista. */
function titulo() {
  const h = document.querySelector('main h1')
  const r = h?.getBoundingClientRect()
  return h && r && r.width > 0 && r.bottom > 0 && r.top < innerHeight ? h : null
}

/** El contorno de lo que flota encima, recortado de la foto. */
function hueco() {
  const huecos = [...document.querySelectorAll<HTMLElement>(ENCIMA)].flatMap((e) => {
    const { left: x, top: y, width: w, height: h } = e.getBoundingClientRect()
    if (w < 1 || h < 1) return []
    const r = Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, w / 2, h / 2)
    return [`M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`]
  })
  return huecos.length ? `path(evenodd,"M0 0H${innerWidth}V${innerHeight}H0Z${huecos.join('')}")` : 'none'
}

function escribe(main: Element | null, desde: Element | null | undefined, sentido: Sentido) {
  let hoja = document.getElementById('pos-paso')
  if (!hoja) {
    hoja = document.createElement('style')
    hoja.id = 'pos-paso'
    document.head.append(hoja)
  }
  const m = main?.getBoundingClientRect() ?? new DOMRect()
  const d = sentido === 'entra' && desde?.isConnected ? desde.getBoundingClientRect() : new DOMRect(0, 0, innerWidth, innerHeight)
  // En la foto y no en <html>: de ahí lo heredaría la página entera, y se volvería a calcular toda justo al tocar.
  hoja.textContent = `::view-transition{--paso-hueco:${hueco()};--paso-ox:${(d.x + d.width / 2 - m.x).toFixed(0)}px;--paso-oy:${(d.y + d.height / 2 - m.y).toFixed(0)}px}`
}

/**
 * De qué lado llega lo que entra. Se dice justo antes de ponerlo, y en <main>: de ahí heredan las medidas de su entrada, y
 * cambiarlas con la pantalla ya puesta (o en <html>) vuelve a calcular la página entera. Por eso tampoco se quita después.
 * «ya»: está en su lugar desde el primer cuadro. Ésa sí se quita, en un rato libre: lo que aparezca luego entra como siempre.
 */
export function llegaDe(sentido?: Sentido | 'ya') {
  const main = document.querySelector('main')
  clearTimeout(porOlvidar)
  if (!sentido) return main?.removeAttribute('data-llega')
  main?.setAttribute('data-llega', sentido)
  if (sentido === 'ya') porOlvidar = window.setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(() => main?.getAttribute('data-llega') === 'ya' && llegaDe()), LLEGAR)
}

/** Pasa a otra pantalla. Regresa cuando la nueva ya está puesta. Otro paso a la mitad releva a éste: nada se forma. */
export async function pasa({ sentido, desde, puerta, conHoja = false, cambia }: Paso): Promise<void> {
  const mio = ++vigente
  const main = document.querySelector('main')
  desmarca()
  raiz().setAttribute('data-paso', conHoja ? 'todo' : sentido)
  if (!conHoja) {
    marca(main, 'data-paso-va')
    marca(titulo(), 'data-paso-titulo')
    marca(puerta, 'data-paso-puerta')
  }
  escribe(main, puerta ?? desde, sentido)
  const vista = (document as ConVista).startViewTransition!(async () => {
    if (mio === vigente) {
      desmarca()
      raiz().setAttribute('data-paso', sentido)
      llegaDe(sentido)
    }
    cambia()
    if (mio !== vigente) return
    marca(titulo(), 'data-paso-titulo')
    await yaLlego(TOPE_3D)
  })
  cruce = vista
  cedeAlDedo(vista)
  // Si el navegador la salta (llegó otra, o la ventana cambió de tamaño), la pantalla nueva ya quedó puesta.
  vista.ready.catch(() => {})
  enPaso(vista.finished)
  vista.finished
    .catch(() => {})
    .finally(() => {
      if (mio !== vigente) return
      cruce = null
      raiz().removeAttribute('data-paso')
    })
  await vista.updateCallbackDone
}

/** Lo que se desplazó por dentro en la pantalla: al sacar un nodo de la página, su scroll se pierde. */
const corridos = new Set<Element>()
if (typeof document !== 'undefined') document.addEventListener?.('scroll', (e) => e.target instanceof Element && corridos.add(e.target), { capture: true, passive: true })

/** Lo que se acaba de poner y se ve ya está en su lugar: no entra además por su cuenta. (Lo que no acaba nunca se deja.) */
export function yaEnSuLugar(en: Element | null) {
  const entran = (en?.getAnimations({ subtree: true }) ?? []).filter((a) => {
    if (!Number.isFinite(Number(a.effect?.getComputedTiming().endTime))) return false
    const r = (a.effect as KeyframeEffect).target?.getBoundingClientRect()
    return !r || (r.top < innerHeight && r.bottom > 0)
  })
  for (const a of entran) a.finish()
}

/** Con más piezas que éstas a la vista, volver a poner la que se quitó tarda más que la que llega. */
const PIEZAS = 150
export function pesaDeMas(estaban: readonly Element[], deMas: readonly Element[]) {
  const piezas = (l: readonly Element[]) => l.reduce((s, n) => s + n.getElementsByTagName('*').length, 0)
  return piezas(estaban) - piezas(deMas) > PIEZAS
}

/** Lo que está debajo de la orilla de la pantalla. Se busca de afuera hacia adentro y sólo en lo que la orilla corta. */
export function loQueNoSeVe(n: Element, orilla: number, hondo = 6): Element[] {
  const { top, bottom } = n.getBoundingClientRect()
  if (top >= orilla) return [n]
  return bottom <= orilla || !hondo ? [] : [...n.children].flatMap((x) => loQueNoSeVe(x, orilla, hondo - 1))
}

/**
 * Atrás y adelante. Ya se conocen y se espera que contesten en el acto: tomar la foto tarda más que ponerla. La nueva se pone
 * en este mismo turno, y la que se quitó, sus propios nodos, se desvanece encima un instante (paso.css, `[data-paso-atras]`).
 * Si pesa de más, la nueva sólo se aclara en su lugar.
 */
export function releva(sentido: Sentido, cambia: () => void) {
  vigente++
  cruce?.skipTransition()
  cruce = null
  desmarca()
  raiz().removeAttribute('data-paso')
  document.querySelector('[data-paso-atras]')?.remove()
  const main = document.querySelector('main')
  const estaban = [...(main?.children ?? [])].map((n) => ({ n: n as HTMLElement, r: n.getBoundingClientRect() }))
  // Lo que quedaba más abajo no se vuelve a poner: en el teléfono es casi toda la pantalla.
  const deMas = estaban.flatMap(({ n }) => loQueNoSeVe(n, innerHeight))
  const pesada = pesaDeMas(estaban.map(({ n }) => n), deMas)
  const puestos = [...corridos].flatMap((n) => (n.isConnected && (n.scrollTop || n.scrollLeft) ? [{ n, x: n.scrollLeft, y: n.scrollTop }] : []))
  corridos.clear()
  llegaDe(pesada ? 'ya' : sentido)
  cambia()
  if (pesada) return void main?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' })
  const seFueron = estaban.filter(({ n, r }) => !n.isConnected && r.width > 0 && !deMas.includes(n))
  if (!main || !seFueron.length) return
  const capa = document.createElement('div')
  capa.setAttribute('data-paso-atras', sentido)
  capa.setAttribute('aria-hidden', 'true')
  capa.setAttribute('inert', '')
  for (const n of deMas) if (!n.isConnected) n.remove()
  for (const { n, r } of seFueron) {
    Object.assign(n.style, { position: 'absolute', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: '0' })
    capa.append(n)
  }
  main.append(capa)
  for (const { n, x, y } of puestos) if (n.isConnected) n.scrollTo({ left: x, top: y, behavior: 'instant' })
  capa.addEventListener('animationend', (e) => e.target === capa && capa.remove())
  // Si la ventana no se ve, la animación no corre.
  window.setTimeout(() => capa.remove(), 600)
}
