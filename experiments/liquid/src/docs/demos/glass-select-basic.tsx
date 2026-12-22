import { useState } from 'react'

import { GlassSelect } from '@/components/liquid-glass/glass-select'

const options = [
  { value: 'standard', label: 'Estándar' },
  { value: 'express', label: 'Exprés' },
  { value: 'same-day', label: 'Mismo día' },
  { value: 'pickup', label: 'En tienda (cerrada hoy)', disabled: true },
]

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Ábrelo: la lista brota de todo el botón, un cuello se estira entre ambos y se rompe, y las
// opciones llegan una por una. Ciérralo y el mismo movimiento se reproduce al revés.
// Detrás, sólo una cuadrícula fina sobre el color de la propia página, centrada en el botón (que
// queda 14px por debajo del centro, bajo su etiqueta).
// La cuadrícula es DOM simple: cada celda dibuja su propia línea superior e izquierda, más tenue hacia el borde.
export default function Demo() {
  const [value, setValue] = useState<string | null>(null)
  return (
    <div className="relative isolate flex h-96 w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-[calc(50%+14px)] left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassSelect label="Entrega" placeholder="Elige una velocidad" options={options} value={value} onValueChange={setValue} />
    </div>
  )
}
