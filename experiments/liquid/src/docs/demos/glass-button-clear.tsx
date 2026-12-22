import { HugeiconsIcon } from '@hugeicons/react'
import { PlayIcon } from '@hugeicons/core-free-icons'

import { GlassButton } from '@/components/liquid-glass'

const COLS = 13
const ROWS = 7

/** 1 cerca del centro de la cuadrícula y baja hasta 0 en su orilla. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// El vidrio transparente dobla lo que tenga detrás: aquí, sólo una cuadrícula fina
// centrada en el vidrio, sobre el color de la propia página. Mira cómo se doblan sus
// líneas en el borde. La cuadrícula es DOM simple: cada celda dibuja su propia línea de
// arriba y de la izquierda, más tenue cuanto más lejos está del vidrio.
export default function Demo() {
  return (
    <div className="relative isolate flex h-72 w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassButton size="xl" tint={0} icon={<HugeiconsIcon icon={PlayIcon} />} iconPosition="start">
        Reproducir
      </GlassButton>
    </div>
  )
}
