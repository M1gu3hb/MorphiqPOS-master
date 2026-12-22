import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { Children, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import { cx, Ico } from './base'
import { useCalma } from './superficies-base'

// El carrusel: scroll-snap horizontal nativo (corre fuera del hilo principal y con el dedo se siente como el
// sistema), puntos que dicen cuál diapositiva es y cuántas hay, y botones de anterior y siguiente.
// Cada diapositiva se anuncia como «2 de 5». Con las flechas del teclado, el carril se mueve de una en una.

export function Carrusel({
  etiqueta,
  children,
  cargando,
  deshabilitado,
  className,
}: {
  etiqueta: string
  children: ReactNode
  cargando?: boolean
  deshabilitado?: boolean
  className?: string
}) {
  const hojas = Children.toArray(children)
  const n = hojas.length
  const carril = useRef<HTMLDivElement>(null)
  const [actual, setActual] = useState(0)
  const calma = useCalma()

  // Cuál es la diapositiva más cercana al borde izquierdo (sin estado por cuadro: sólo cuando cambia).
  useEffect(() => {
    const el = carril.current
    if (!el) return
    let cuadro = 0
    const leer = () => {
      cuadro = 0
      const hijos = Array.from(el.children) as HTMLElement[]
      let mejor = 0
      let dist = Infinity
      hijos.forEach((h, j) => {
        const d = Math.abs(h.offsetLeft - el.offsetLeft - el.scrollLeft)
        if (d < dist) ((dist = d), (mejor = j))
      })
      setActual(mejor)
    }
    const alScroll = () => {
      if (!cuadro) cuadro = requestAnimationFrame(leer)
    }
    el.addEventListener('scroll', alScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', alScroll)
      cancelAnimationFrame(cuadro)
    }
  }, [n, cargando])

  const ir = (j: number) => {
    const el = carril.current
    const h = el?.children[Math.max(0, Math.min(n - 1, j))] as HTMLElement | undefined
    if (!el || !h) return
    el.scrollTo({ left: h.offsetLeft - el.offsetLeft, behavior: calma ? 'auto' : 'smooth' })
  }
  const alTeclear = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') (e.preventDefault(), ir(actual + 1))
    else if (e.key === 'ArrowLeft') (e.preventDefault(), ir(actual - 1))
    else if (e.key === 'Home') (e.preventDefault(), ir(0))
    else if (e.key === 'End') (e.preventDefault(), ir(n - 1))
  }

  return (
    <section aria-roledescription="carrusel" aria-label={etiqueta} className={cx('s-carrusel', className)} data-deshabilitado={deshabilitado ? '' : undefined}>
      {cargando ? (
        <div role="status" className="s-carril" data-cargando>
          <span className="sr-only">Cargando las diapositivas…</span>
          {[0, 1].map((j) => (
            <div key={j} aria-hidden className="s-diapo">
              <span className="a-hueso h-3 w-20 rounded-full" />
              <span className="a-hueso mt-auto h-6 w-3/4 rounded-full" />
              <span className="a-hueso mt-2.5 h-3 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : (
        <div ref={carril} role="group" className="s-carril a-desliza-x" tabIndex={deshabilitado ? -1 : 0} aria-live="off" aria-label={`${etiqueta}, diapositivas. Flechas izquierda y derecha para moverte.`} onKeyDown={alTeclear}>
          {hojas.map((h, j) => (
            <div key={j} role="group" aria-roledescription="diapositiva" aria-label={`${j + 1} de ${n}`} className="s-diapo-caja">
              {h}
            </div>
          ))}
        </div>
      )}
      <div className="s-carrusel-pie">
        <button type="button" className="a-redondo s-pila-b" aria-label="Diapositiva anterior" disabled={cargando || deshabilitado} aria-disabled={actual === 0 || undefined} onClick={() => actual > 0 && ir(actual - 1)}>
          <Ico icon={ArrowLeft01Icon} size={18} />
        </button>
        <div className="s-puntos" role="group" aria-label={`Diapositiva ${actual + 1} de ${n}`}>
          {hojas.map((_, j) => (
            <button key={j} type="button" className="s-punto" aria-label={`Ir a la diapositiva ${j + 1} de ${n}`} aria-current={j === actual ? 'true' : undefined} disabled={cargando || deshabilitado} onClick={() => ir(j)} />
          ))}
        </div>
        <button type="button" className="a-redondo s-pila-b" aria-label="Diapositiva siguiente" disabled={cargando || deshabilitado} aria-disabled={actual >= n - 1 || undefined} onClick={() => actual < n - 1 && ir(actual + 1)}>
          <Ico icon={ArrowRight01Icon} size={18} />
        </button>
      </div>
    </section>
  )
}
