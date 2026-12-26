import { useLayoutEffect, type RefObject } from 'react'

/** El pase puede verse achicado con `zoom`: sus medidas vienen en la escala de cada pieza. */
const escala = (n: HTMLElement) => (n as { currentCSSZoom?: number }).currentCSSZoom ?? 1
/** Dónde queda `el` dentro de `raiz`, sin contar lo que se esté moviendo. */
function donde(el: HTMLElement, raiz: HTMLElement) {
  let [x, y] = [0, 0]
  for (let n = el; n !== raiz; ) {
    x += n.offsetLeft * escala(n)
    y += n.offsetTop * escala(n)
    const de = n.offsetParent as HTMLElement | null
    if (!de) {
      // Está fijo en la pantalla: se cuenta lo que se ha bajado la página.
      const r = raiz.getBoundingClientRect()
      x -= r.left
      y -= r.top
      break
    }
    n = de
  }
  const [w, h] = [el.offsetWidth * escala(el), el.offsetHeight * escala(el)]
  return { x: x + w / 2, y: y + h / 2, w, h }
}
type Caja = ReturnType<typeof donde>
/** Cuánto se recorre y crece `a` para quedar en `b`. En un hueco más alto que ancho se pone de pie: su largo es el alto del hueco. */
export function comoSePosa(a: Caja, b: Caja) {
  const parada = b.h > b.w
  return { '--tx': `${(b.x - a.x).toFixed(1)}px`, '--ty': `${(b.y - a.y).toFixed(1)}px`, '--k': ((parada ? b.h : b.w) / a.w).toFixed(4), '--parada': parada ? '90deg' : '0deg' }
}

/**
 * La tarjeta se posa en un hueco (el de la cartera, el de «Enséñalo en la caja») sin dejar de ser la misma: se recorre desde donde vive.
 * Pone `--tx`, `--ty`, `--k` y `--parada` en su lugar; sin hueco, los quita y regresa.
 */
export function usePosar(raiz: RefObject<HTMLElement | null>, lugar: RefObject<HTMLElement | null>, hueco: RefObject<HTMLElement | null> | null) {
  useLayoutEffect(() => {
    const acomoda = () => {
      const [c, r, h] = [lugar.current, raiz.current, hueco?.current]
      if (!c || !r) return
      if (!h) return ['--tx', '--ty', '--k', '--parada'].forEach((v) => c.style.removeProperty(v))
      for (const [k, v] of Object.entries(comoSePosa(donde(c, r), donde(h, r)))) c.style.setProperty(k, v)
    }
    acomoda()
    const o = new ResizeObserver(acomoda)
    if (raiz.current) o.observe(raiz.current)
    return () => o.disconnect()
  }, [raiz, lugar, hueco])
}
