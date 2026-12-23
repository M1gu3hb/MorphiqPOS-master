import type { Categoria } from '~/data/menu'

/** El platillo sale del botón y cae en su lugar de la mesa de abajo. En calma, nada viaja. */
export function vuela(raiz: HTMLElement | null, cat: Categoria, desde: Element) {
  const silla = raiz?.querySelector('.p-muelle .p-silla[data-yo], .p-muelle .p-pedido')
  if (!raiz || !silla || document.documentElement.dataset.movimiento === 'calma' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const [c, a, b] = [raiz, desde, silla].map((e) => e.getBoundingClientRect())
  // En «Portal QR» la caja se ve reducida: se mide en sus propios pixeles.
  const escala = c.width / raiz.offsetWidth || 1
  const de = [(a.left + a.width / 2 - c.left) / escala, (a.top + a.height / 2 - c.top) / escala]
  const hasta = [(b.left + b.width / 2 - c.left) / escala, (b.top - c.top) / escala]
  const g = document.createElement('span')
  g.className = 'p-vuela'
  g.dataset.categoria = cat
  g.setAttribute('aria-hidden', 'true')
  raiz.append(g)
  const viaje = g.animate(
    [
      { transform: `translate(${de[0]}px, ${de[1]}px) scale(0.9)` },
      { offset: 0.42, transform: `translate(${de[0] + (hasta[0] - de[0]) * 0.5}px, ${de[1] - 46}px) scale(1.1)` },
      { transform: `translate(${hasta[0]}px, ${hasta[1]}px) scale(0.24)` },
    ],
    { duration: 620, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' },
  )
  const quita = () => g.remove()
  viaje.finished.then(quita, quita)
}
