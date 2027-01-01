import { dondeCabe, type Caja } from './senal-lugar'

// Lo que hay en la pantalla en este momento, para que la señal (ui/senal.tsx) no tape nada que se toque.

const CONTROLES = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=slider], [role=button], .a-nav, [popover]:popover-open'
/** Lo que se separa de la orilla y de lo de abajo (px). */
const ORILLA = 12

const cajaDe = (r: DOMRect): Caja => ({ x: r.left, y: r.top, ancho: r.width, alto: r.height })
const seVe = (c: Caja) => c.ancho > 1 && c.alto > 1
const corta = (a: Caja, b: Caja): Caja => {
  const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)]
  return { x, y, ancho: Math.min(a.x + a.ancho, b.x + b.ancho) - x, alto: Math.min(a.y + a.alto, b.y + b.alto) - y }
}

/** Lo que de verdad se alcanza a ver adentro de cada cosa: lo que se sale de una lista que se recorre, o de la pantalla del teléfono, no estorba. */
function ventanas() {
  const sabidas = new Map<Element, Caja>()
  const todo: Caja = { x: 0, y: 0, ancho: innerWidth, alto: innerHeight }
  return function ventana(e: Element | null): Caja {
    if (!e || e === document.body) return todo
    const ya = sabidas.get(e)
    if (ya) return ya
    const { position, overflowX, overflowY } = getComputedStyle(e)
    const fuera = position === 'fixed' ? todo : ventana(e.parentElement)
    // Cada lado por su cuenta: la página recorta lo que se sale a lo ancho, no lo que sigue hacia abajo.
    const { x, y, ancho, alto } = cajaDe(e.getBoundingClientRect())
    const aLoAncho = overflowX === 'visible' ? fuera : { ...fuera, x, ancho }
    const suya = corta(fuera, overflowY === 'visible' ? aLoAncho : { ...aLoAncho, y, alto })
    sabidas.set(e, suya)
    return suya
  }
}

function letras(donde: Element, ventana: (e: Element | null) => Caja, menos: (e: Element) => boolean): Caja[] {
  const anda = document.createTreeWalker(donde, NodeFilter.SHOW_TEXT)
  const van: Caja[] = []
  const r = document.createRange()
  for (let n = anda.nextNode(); n; n = anda.nextNode()) {
    if (!n.nodeValue?.trim() || menos(n.parentElement!)) continue
    r.selectNodeContents(n)
    for (const c of r.getClientRects()) van.push(corta(cajaDe(c), ventana(n.parentElement)))
  }
  return van.filter(seVe)
}

/** Dónde va, según lo que mide y lo que haya ahora en la pantalla. */
export function sitioDe(senal: HTMLElement, muestra: string, panel: string): Readonly<{ x: number; y: number }> {
  const donde: Element = senal.closest('dialog') ?? document.body
  const suya = document.querySelector(muestra)
  const fuera = (e: Element) => senal.contains(e) || e.matches('.sr-only, .sr-only *') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const todos = [...donde.querySelectorAll(CONTROLES)].filter((e) => e !== senal && !fuera(e))
  const esSuyo = (e: Element) => !!suya?.contains(e)
  const ventana = ventanas()
  const cajas = (son: readonly Element[]) => son.map((e) => corta(cajaDe(e.getBoundingClientRect()), ventana(getComputedStyle(e).position === 'fixed' ? null : e.parentElement))).filter(seVe)
  const controles = cajas(todos.filter((e) => !esSuyo(e)))
  const deLaMuestra = cajas(todos.filter(esSuyo))
  const textos = letras(donde, ventana, (e) => fuera(e) || esSuyo(e))
  // Con el panel al lado, del lado de la muestra; si va debajo, a lo ancho de la pantalla.
  const p = document.querySelector(panel)?.getBoundingClientRect()
  const orilla = Math.max(ORILLA, document.querySelector('main')?.getBoundingClientRect().left ?? 0)
  const { offsetWidth: ancho, offsetHeight: alto } = senal
  const alLado = donde === document.body && !!p && p.left - orilla >= ancho + ORILLA
  const [x, hasta] = alLado ? [orilla, p.left - ORILLA] : [ORILLA, innerWidth - ORILLA]
  const region = { x, y: ORILLA, ancho: hasta - x, alto: innerHeight - 2 * ORILLA }
  return dondeCabe({ ancho, alto, region, hacia: { x: x + region.ancho / 2, y: innerHeight - ORILLA - alto / 2 }, controles, deLaMuestra, textos })
}
