import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import { cx, vars } from './base'

// La línea de tiempo arrastrable: una regla de horas que se mueve bajo una aguja fija en el centro y se
// ajusta a cuartos de hora al soltar (para elegir, por ejemplo, la hora de una reserva). Los valores son
// minutos desde la medianoche. Es un `slider`: flechas ±15 min, Re Pág y Av Pág ±1 h, Inicio y Fin.
// Quien no puede arrastrar también la usa: un toque sin arrastre lleva a la aguja la hora tocada.

const PX_MIN = 3

export const horaTexto = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export function LineaTiempo({
  valor,
  alCambiar,
  min = 12 * 60,
  max = 24 * 60,
  paso = 15,
  etiqueta,
  deshabilitado,
  forzar,
  className,
}: {
  /** Minutos desde la medianoche: 20:15 es 1215. */
  valor: number
  alCambiar: (v: number) => void
  min?: number
  max?: number
  paso?: number
  etiqueta: string
  deshabilitado?: boolean
  forzar?: 'encima' | 'presionado'
  className?: string
}) {
  // Mientras se arrastra, la regla sigue al dedo sin ajustarse (`libre`); al soltar cae en el cuarto.
  const [libre, setLibre] = useState<number | null>(null)
  const agarre = useRef<{ x: number; desde: number; lejos: number } | null>(null)
  const poner = (v: number) => {
    const justo = Math.max(min, Math.min(max, Math.round((v - min) / paso) * paso + min))
    if (justo !== valor) alCambiar(justo)
  }
  const mover = (e: PointerEvent) => {
    if (!agarre.current) return
    agarre.current.lejos = Math.max(agarre.current.lejos, Math.abs(e.clientX - agarre.current.x))
    const m = Math.max(min, Math.min(max, agarre.current.desde - (e.clientX - agarre.current.x) / PX_MIN))
    setLibre(m)
    poner(m)
  }
  const soltar = () => {
    agarre.current = null
    setLibre(null)
  }
  // Un toque (casi sin moverse): la hora que estaba bajo el dedo va a la aguja del centro.
  const tocar = (e: PointerEvent<HTMLDivElement>) => {
    const a = agarre.current
    if (a && a.lejos < 5) {
      const r = e.currentTarget.getBoundingClientRect()
      poner(a.desde + (e.clientX - (r.left + r.width / 2)) / PX_MIN)
    }
    soltar()
  }
  const tecla = (e: KeyboardEvent) => {
    const a: Record<string, number> = { ArrowRight: valor + paso, ArrowUp: valor + paso, ArrowLeft: valor - paso, ArrowDown: valor - paso, PageUp: valor + 60, PageDown: valor - 60, Home: min, End: max }
    if (!(e.key in a)) return
    e.preventDefault()
    poner(a[e.key])
  }
  const horas: number[] = []
  for (let h = Math.ceil(min / 60); h * 60 <= max; h++) horas.push(h)
  const en = libre ?? valor
  return (
    <div
      role="slider"
      tabIndex={deshabilitado ? -1 : 0}
      aria-label={etiqueta}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={valor}
      aria-valuetext={horaTexto(valor)}
      aria-disabled={deshabilitado || undefined}
      data-arrastra={libre !== null ? '' : undefined}
      data-forzar={forzar}
      className={cx('a-regla', className)}
      style={vars({ '--px-min': `${PX_MIN}px` })}
      onKeyDown={deshabilitado ? undefined : tecla}
      onPointerDown={(e) => {
        if (e.button !== 0 || deshabilitado) return
        e.currentTarget.setPointerCapture(e.pointerId)
        agarre.current = { x: e.clientX, desde: valor, lejos: 0 }
        setLibre(valor)
      }}
      onPointerMove={mover}
      onPointerUp={tocar}
      onPointerCancel={soltar}
      onLostPointerCapture={soltar}
    >
      <output aria-hidden className="a-regla-hora">
        {horaTexto(valor)}
      </output>
      <div aria-hidden className="a-regla-ventana">
        <div className="a-regla-regla" style={{ width: (max - min) * PX_MIN, transform: `translate3d(${-(en - min) * PX_MIN}px,0,0)` }}>
          {horas.map((h) => (
            <span key={h} className="a-regla-rotulo" data-aqui={Math.abs(h * 60 - valor) < 1 ? '' : undefined} style={{ left: (h * 60 - min) * PX_MIN }}>
              {String(h % 24).padStart(2, '0')}
            </span>
          ))}
        </div>
      </div>
      <span aria-hidden className="a-regla-aguja" />
    </div>
  )
}
