import { useRef, useState, type KeyboardEvent } from 'react'

import { cx, Ico, vars, type IconoDe } from './base'
import type { Forzar } from './superficies-base'

// La barra vertical de íconos: una cápsula de cristal con una opción elegida que se marca con una lente que
// se desliza con resorte. Es una barra de herramientas (`role="toolbar"`): una sola parada con Tab, flechas
// arriba y abajo para moverse (Inicio y Fin saltan a los extremos) y Enter o espacio para elegir.
// Cada ícono dice su nombre en un globo; sin cursor aparece al enfocar con teclado.

export type ItemBarra = { id: string; etiqueta: string; icono: IconoDe; deshabilitado?: boolean }

export function BarraIconos({
  items,
  valor,
  alCambiar,
  etiqueta,
  lado = 'derecha',
  cargando,
  forzar,
  forzarEn = 1,
  className,
}: {
  items: readonly ItemBarra[]
  valor: string
  alCambiar: (id: string) => void
  /** Cómo se llama la barra para quien la oye. */
  etiqueta: string
  /** De qué lado sale el globo del nombre. */
  lado?: 'izquierda' | 'derecha'
  cargando?: boolean
  /** Fuerza «encima» o «presionado» en el ícono `forzarEn` (para la muestra). */
  forzar?: Forzar
  forzarEn?: number
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const elegido = Math.max(0, items.findIndex((x) => x.id === valor))
  // Tabindex móvil: la parada de Tab es el ícono con el foco de teclado (al principio, el elegido).
  const [foco, setFoco] = useState(elegido)
  const activos = items.map((x, n) => (x.deshabilitado ? -1 : n)).filter((n) => n >= 0)

  const ir = (n: number) => {
    setFoco(n)
    ref.current?.querySelectorAll<HTMLButtonElement>('button')[n]?.focus()
  }
  const alTeclear = (e: KeyboardEvent) => {
    const pos = activos.indexOf(foco)
    let sig: number | undefined
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') sig = activos[(pos + 1) % activos.length]
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') sig = activos[(pos - 1 + activos.length) % activos.length]
    else if (e.key === 'Home') sig = activos[0]
    else if (e.key === 'End') sig = activos[activos.length - 1]
    if (sig === undefined) return
    e.preventDefault()
    ir(sig)
  }

  if (cargando)
    return (
      <div role="status" className={cx('s-barra', className)} data-cargando>
        <span className="sr-only">Cargando la barra…</span>
        {items.map((x) => (
          <span key={x.id} aria-hidden className="s-barra-b">
            <span className="a-hueso size-[22px] rounded-full" />
          </span>
        ))}
      </div>
    )

  return (
    <div ref={ref} role="toolbar" aria-orientation="vertical" aria-label={etiqueta} onKeyDown={alTeclear} className={cx('s-barra', className)} data-lado={lado} style={vars({ '--n': elegido })}>
      <span aria-hidden className="s-barra-lente" />
      {items.map((x, n) => (
        <button
          key={x.id}
          type="button"
          aria-label={x.etiqueta}
          aria-pressed={n === elegido}
          disabled={x.deshabilitado}
          tabIndex={n === foco ? 0 : -1}
          data-forzar={n === forzarEn ? forzar : undefined}
          className="s-barra-b"
          onFocus={() => setFoco(n)}
          onClick={() => alCambiar(x.id)}
        >
          <Ico icon={x.icono} size={21} />
          <span aria-hidden className="s-globo">
            {x.etiqueta}
          </span>
        </button>
      ))}
    </div>
  )
}
