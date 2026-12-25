import { getGlassEngine, glassEngineOnItsWay } from '@/components/liquid-glass/engine'
import { prefs } from '~/site/prefs'
import { CURVAS, TIEMPOS } from '~/tokens'

import { graciaDelVidrio } from './vidrio-tarde'

// Un vidrio se ve final desde el primer cuadro (ronda 4). Antes, el vidrio del kit se encendía casi un segundo
// después de armarse la pantalla y mientras tanto se veía el cristal de CSS que lo esperaba, más plano y de otro
// tono: la comanda, «Enviar a cocina» o la barra cambiaban de aspecto a la vista. Ahora el vidrio se monta con su
// pantalla y su anfitrión no se deja ver hasta que el vidrio dibujó (`data-glass-ready`, que el kit pone después
// del primer cuadro dibujado): la tarjeta que entra espera con su entrada en pausa en el primer cuadro, y lo demás
// aparece con un fundido corto. Sin WebGL2 no se espera nada, y si el vidrio no dibuja a tiempo (TOPE_MS) la pieza
// se muestra con su cristal de CSS, como antes. La primera vez en un navegador el vidrio se compila: eso no se espera (ui/vidrio-tarde.ts).

/** Lo más que se espera a que un vidrio dibuje antes de mostrar la pieza sin él. */
const TOPE_MS = 700

const sostenidos = new WeakSet<HTMLElement>()

/** Si el anfitrión lleva una capa de vidrio (GlassLayer: su lienzo es hijo directo, debajo del contenido). La lente
 *  que viaja en el segmentado (GlassLens, encima) no es un vidrio en reposo y no avisa que dibujó. */
const conCapa = (h: HTMLElement) => h.querySelector<HTMLCanvasElement>(':scope > canvas')?.style.zIndex === '-1'

/** Los anfitriones con vidrio del kit montado, sin los menús líquidos ni las gotas. */
function anfitriones(raiz: Element): HTMLElement[] {
  const todos = [...(raiz.matches('[data-glass-host]') ? [raiz] : []), ...raiz.querySelectorAll('[data-glass-host]')] as HTMLElement[]
  return todos.filter((h) => !('glassReady' in h.dataset) && conCapa(h) && !h.closest('[data-glass-popup], [data-glass-skip]'))
}

/** Lo que dura, después de entrar una pantalla, la vigilancia de vidrios que se montan un momento después (el del
 *  engrane, que espera a saber si los menús son líquidos). */
const VENTANA_MS = 1500
let vigia: MutationObserver | null = null
let finVigia = 0

/** Sostiene los vidrios que acaban de entrar en `raiz` hasta que dibujan. Se llama al montar cada pantalla, antes de pintar. */
export function sostenerVidrios(raiz: Element | null) {
  if (!raiz) return
  const motor = getGlassEngine()
  const tope = glassEngineOnItsWay() ? graciaDelVidrio() : motor && TOPE_MS
  if (!tope) return
  sostener(anfitriones(raiz), tope)
  // Y los que se monten en el rato que sigue: su lienzo llega en otro render.
  vigia ??= new MutationObserver((cambios) => {
    const nuevos = new Set<HTMLElement>()
    for (const c of cambios)
      for (const n of c.addedNodes) {
        const host = n instanceof HTMLCanvasElement ? n.parentElement : n instanceof Element ? n : null
        if (host) for (const h of anfitriones(host)) nuevos.add(h)
      }
    if (nuevos.size) sostener([...nuevos], glassEngineOnItsWay() ? graciaDelVidrio() : TOPE_MS)
  })
  vigia.observe(document.body, { childList: true, subtree: true })
  window.clearTimeout(finVigia)
  finVigia = window.setTimeout(() => vigia?.disconnect(), VENTANA_MS)
}

/**
 * Que el vidrio vuelva a fotografiar la página. Un `GlassLayer` lo hace con `glass-measure`. El botón de un menú
 * líquido (`data-glass-anchor`, glass-popup del kit) no lo escucha: sólo vuelve a mirar cuando cambia de tamaño, así
 * que se le cambia 1 px durante dos cuadros (no se alcanza a ver). Sin esto se quedaba con la foto de la pantalla
 * entrando: la píldora de la comanda se veía lechosa y se aclaraba de golpe con la primera gota.
 */
function remirar(host: HTMLElement) {
  if (!host.isConnected) return
  if (!host.hasAttribute('data-glass-anchor')) return void host.dispatchEvent(new Event('glass-measure'))
  const antes = host.style.minWidth
  host.style.minWidth = `${host.getBoundingClientRect().width / (parseFloat(getComputedStyle(host).scale) || 1) + 1}px`
  requestAnimationFrame(() => requestAnimationFrame(() => (host.style.minWidth = antes)))
}

function sostener(hosts: HTMLElement[], espera: number) {
  if (!espera) return
  const calma = prefs().movimiento === 'calma'
  for (const host of hosts) {
    if (sostenidos.has(host)) continue
    sostenidos.add(host)
    host.setAttribute('data-vidrio-espera', '')
    const entra = host.classList.contains('a-entra')
    let suelto = false
    const suelta = () => {
      if (suelto) return
      suelto = true
      mira.disconnect()
      window.clearTimeout(tope)
      sostenidos.delete(host)
      if (!host.isConnected) return
      host.removeAttribute('data-vidrio-espera')
      // La tarjeta que entra sigue con su entrada; lo demás se funde.
      if (!entra) host.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calma ? 160 : 220, easing: CURVAS.salida })
      // Su primera foto de la página se tomó con la pantalla entrando: ya armada, el vidrio toma una nueva.
      window.setTimeout(() => remirar(host), TIEMPOS.vidrio)
    }
    const mira = new MutationObserver(() => {
      if ('glassReady' in host.dataset) suelta()
    })
    mira.observe(host, { attributes: true, attributeFilter: ['data-glass-ready'] })
    const tope = window.setTimeout(suelta, espera)
  }
}
