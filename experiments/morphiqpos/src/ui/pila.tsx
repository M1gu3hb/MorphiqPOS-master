import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

import { cx, Ico, vars } from './base'

// La pila de tarjetas: una asoma detrás de otra. La de enfrente se pasa con los botones, con las flechas del
// teclado (cuando tiene el foco) o arrastrándola; la de atrás sube a su lugar. Se ven tres como máximo.
// En «calma» el cambio es directo, sin vuelo ni resorte (lo decide el CSS; el arrastre sigue al dedo).

export type CartaPila = { id: string; etiqueta: string; titulo: string; texto: string }

const UMBRAL = 72

export function Pila({
  cartas,
  etiqueta,
  cargando,
  deshabilitada,
  forzar,
  className,
  pie,
}: {
  cartas: readonly CartaPila[]
  etiqueta: string
  cargando?: boolean
  deshabilitada?: boolean
  /** Fuerza «presionado» en la carta de enfrente (para la muestra). */
  forzar?: 'presionado'
  className?: string
  pie?: ReactNode
}) {
  const n = cartas.length
  const [tope, setTope] = useState(0)
  const [vuela, setVuela] = useState<{ id: string; dir: 1 | -1 } | null>(null)
  const arrastre = useRef<{ x: number; id: number } | null>(null)
  const frente = useRef<HTMLElement | null>(null)

  // Si el foco estaba en la carta que se fue, pasa a la que quedó de frente (si no, las flechas se pierden).
  const escena = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (escena.current?.contains(document.activeElement) && document.activeElement !== frente.current) frente.current?.focus({ preventScroll: true })
  }, [tope])

  const pasar = (dir: 1 | -1) => {
    if (deshabilitada || n < 2) return
    const saliente = cartas[tope % n]
    if (dir === 1) setVuela({ id: saliente.id, dir })
    setTope((t) => (t + dir + n) % n)
    if (dir === 1) window.setTimeout(() => setVuela(null), 340)
  }

  const alTeclear = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') (e.preventDefault(), pasar(1))
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') (e.preventDefault(), pasar(-1))
  }
  const dx = (e: PointerEvent) => (arrastre.current ? e.clientX - arrastre.current.x : 0)
  const abajo = (e: PointerEvent<HTMLElement>) => {
    if (deshabilitada || e.button > 0) return
    arrastre.current = { x: e.clientX, id: e.pointerId }
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.setAttribute('data-arrastra', '')
  }
  const mueve = (e: PointerEvent<HTMLElement>) => {
    if (!arrastre.current) return
    const d = dx(e)
    e.currentTarget.style.setProperty('--dx', `${d}px`)
    e.currentTarget.style.setProperty('--giro', `${Math.max(-14, Math.min(14, d / 18))}deg`)
  }
  const suelta = (e: PointerEvent<HTMLElement>) => {
    if (!arrastre.current) return
    const d = dx(e)
    arrastre.current = null
    const el = e.currentTarget
    el.removeAttribute('data-arrastra')
    el.style.removeProperty('--dx')
    el.style.removeProperty('--giro')
    if (Math.abs(d) > UMBRAL) pasar(d < 0 ? 1 : -1)
  }

  if (cargando)
    return (
      <div role="status" className={cx('s-pila', className)} data-cargando>
        <span className="sr-only">Cargando las tarjetas…</span>
        <div aria-hidden className="s-pila-escena">
          {[2, 1, 0].map((d) => (
            <div key={d} className="s-carta" data-atras={d > 0 ? '' : undefined} style={vars({ '--d': d })}>
              <span className="a-hueso h-3 w-16 rounded-full" />
              <span className="a-hueso mt-4 h-5 w-4/5 rounded-full" />
              <span className="a-hueso mt-2.5 h-3 w-full rounded-full" />
              <span className="a-hueso mt-2 h-3 w-3/5 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    )

  return (
    <div role="group" aria-roledescription="pila de tarjetas" aria-label={etiqueta} className={cx('s-pila', className)} data-deshabilitada={deshabilitada ? '' : undefined}>
      <div ref={escena} className="s-pila-escena">
        {cartas.map((c, j) => {
          const d = (j - tope + n) % n
          const esFrente = d === 0
          return (
            <article
              key={c.id}
              ref={esFrente ? frente : undefined}
              tabIndex={esFrente && !deshabilitada ? 0 : -1}
              aria-hidden={!esFrente}
              aria-label={esFrente ? `${c.titulo}. Tarjeta ${j + 1} de ${n}. Flechas para pasar.` : undefined}
              data-frente={esFrente ? '' : undefined}
              data-atras={esFrente ? undefined : ''}
              data-vuela={vuela?.id === c.id ? '' : undefined}
              data-forzar={esFrente ? forzar : undefined}
              className="s-carta"
              style={vars({ '--d': Math.min(d, 3) })}
              onKeyDown={esFrente ? alTeclear : undefined}
              onPointerDown={esFrente ? abajo : undefined}
              onPointerMove={esFrente ? mueve : undefined}
              onPointerUp={esFrente ? suelta : undefined}
              onPointerCancel={esFrente ? suelta : undefined}
            >
              <span className="a-etiqueta">{c.etiqueta}</span>
              <h3 className="mt-3 text-[1.1875rem] leading-snug font-normal tracking-[-0.02em] text-pretty">{c.titulo}</h3>
              <p className="a-etiqueta mt-2 text-pretty">{c.texto}</p>
            </article>
          )
        })}
      </div>
      <div className="s-pila-pie">
        <button type="button" className="a-redondo s-pila-b" aria-label="Tarjeta anterior" disabled={deshabilitada || n < 2} onClick={() => pasar(-1)}>
          <Ico icon={ArrowLeft01Icon} size={18} />
        </button>
        <span className="a-etiqueta tabular-nums" aria-live="polite">
          {n ? `${tope + 1} de ${n}` : 'Sin tarjetas'}
        </span>
        <button type="button" className="a-redondo s-pila-b" aria-label="Tarjeta siguiente" disabled={deshabilitada || n < 2} onClick={() => pasar(1)}>
          <Ico icon={ArrowRight01Icon} size={18} />
        </button>
        {pie}
      </div>
    </div>
  )
}
