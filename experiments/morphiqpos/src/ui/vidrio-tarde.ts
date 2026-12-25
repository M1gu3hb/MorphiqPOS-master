import { useSyncExternalStore } from 'react'

import { getGlassEngine, onGlassEngine } from '@/components/liquid-glass/engine'
import { prefs } from '~/site/prefs'
import { CURVAS } from '~/tokens'

// La primera vez que un navegador ve el vidrio, la tarjeta de video lo compila: unos 9 segundos en Windows, con la página
// detenida. Ya no se le espera: la pantalla sale con el cristal de la versión ligera, se usa, y cuando el vidrio llega se
// funden uno en el otro. Las demás veces ya está compilado y se ve final desde el primer cuadro (ui/vidrio-listo.ts).

/** Lo que se le da para llegar, desde que se le pide. Ya compilado contesta mucho antes. */
const GRACIA_MS = 300
/** Lo que tarda en fundirse, y en calma. */
const FUNDE_MS = { normal: 480, calma: 160 }
/** Un vidrio que no dibujó en este rato ya no se funde: entra cuando se ve. */
const VIGILA_MS = 3000
/** Los cuadros que el navegador puede adelantar mientras la tarjeta de video está ocupada: el siguiente ya es de veras. */
const CUADROS_DE_ESPERA = 4

/** Si hay vidrio del kit. Cambia solo cuando llega tarde. */
export const useMotorDeVidrio = () => useSyncExternalStore(onGlassEngine, () => !!getGlassEngine(), () => false)

let pedido = 0
// Antes que los vidrios: en cuanto se arman, el cristal ya no está.
onGlassEngine(() => {
  pedido = 0
  fundirLosQueSeVen()
}, true)

/** Cuánto más se sostiene una pieza mientras el vidrio se compila (ms). 0 = ya se mostró con su cristal. */
export function graciaDelVidrio() {
  pedido ||= performance.now()
  return Math.max(0, GRACIA_MS - (performance.now() - pedido))
}

/** Los que ya se ven con su cristal: cada uno se funde con su vidrio cuando éste dibuja. */
function fundirLosQueSeVen() {
  for (const lienzo of document.querySelectorAll<HTMLCanvasElement>('canvas[aria-hidden]')) {
    const host = lienzo.parentElement
    if (!host || lienzo.style.zIndex !== '-1' || 'glassReady' in host.dataset || host.closest('[data-vidrio-espera], [data-glass-popup], .a-gota')) continue
    const { top, bottom, width } = host.getBoundingClientRect()
    if (width && bottom > 0 && top < innerHeight) fundir(host, lienzo)
  }
}

const trasCuadros = (n: number, luego: () => void): number => requestAnimationFrame(() => (n > 1 ? void trasCuadros(n - 1, luego) : luego()))

function fundir(host: HTMLElement, lienzo: HTMLCanvasElement) {
  const era = document.createElement('span')
  const st = getComputedStyle(host)
  const orilla = parseFloat(st.borderTopWidth) || 0
  // El cristal tal como está, en una capa propia: cada foto de la página la salta y no ocupa lugar. Se pone desde antes, casi
  // sin verse, para que ya esté pintada cuando el vidrio dibuje: puesta en ese momento, faltaba dos o tres cuadros.
  era.setAttribute('aria-hidden', '')
  era.dataset.glassSkip = ''
  era.style.cssText = `position:absolute;inset:${-orilla}px;z-index:-1;pointer-events:none;opacity:0.01`
  for (const p of ['background', 'border', 'borderRadius', 'boxShadow', 'backdropFilter'] as const) era.style[p] = st[p]
  host.append(era)
  const quita = () => era.remove()
  const mira = new MutationObserver(() => {
    if (!('glassReady' in host.dataset)) return
    mira.disconnect()
    window.clearTimeout(tope)
    const como = { duration: prefs().movimiento === 'calma' ? FUNDE_MS.calma : FUNDE_MS.normal, easing: CURVAS.salida }
    const entra = lienzo.animate([{ opacity: 0 }, { opacity: 1 }], { ...como, fill: 'backwards' })
    const sale = era.animate([{ opacity: 1 }, { opacity: 0 }], { ...como, fill: 'both' })
    sale.finished.then(quita, quita)
    // Al dibujar vidrio por primera vez la tarjeta de video se detiene un tercio de segundo: si el fundido corriera desde ya,
    // pasaría sin que nadie lo viera.
    entra.pause()
    sale.pause()
    trasCuadros(CUADROS_DE_ESPERA, () => {
      entra.play()
      sale.play()
    })
  })
  mira.observe(host, { attributes: true, attributeFilter: ['data-glass-ready'] })
  const tope = window.setTimeout(() => (mira.disconnect(), quita()), VIGILA_MS)
}
