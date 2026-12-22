import { HugeiconsIcon } from '@hugeicons/react'
import { AlarmClockIcon, MoonIcon, SunriseIcon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { GlassPopover, GlassPopoverClose, GlassPopoverContent, GlassPopoverDescription, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'

const times = [
  { id: 'hour', label: 'En una hora', icon: AlarmClockIcon },
  { id: 'tonight', label: 'Esta noche a las 8', icon: MoonIcon },
  { id: 'tomorrow', label: 'Mañana en la mañana', icon: SunriseIcon },
]

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Presiónalo: el botón suelta su etiqueta y se despliega, justo donde está, en el popover:
// redondo por completo, un poco más allá de su tamaño y luego asentado. Elige una hora y se
// vuelve a plegar en el botón.
// Detrás, sólo la cuadrícula fina de la demo de Button sobre el color de la propia página,
// centrada en el botón: DOM simple, cada celda dibuja su propia línea superior e izquierda, más
// tenue hacia el borde.
export default function Demo() {
  const [picked, setPicked] = useState<string | null>(null)
  return (
    <div className="relative isolate flex h-[30rem] w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassPopover>
        <GlassPopoverTrigger>
          <HugeiconsIcon icon={AlarmClockIcon} />
          {times.find((t) => t.id === picked)?.label ?? 'Recordarme'}
        </GlassPopoverTrigger>
        <GlassPopoverContent>
          <GlassPopoverTitle>Recordarme</GlassPopoverTitle>
          <GlassPopoverDescription>Te enviaremos una notificación y luego te dejaremos en paz.</GlassPopoverDescription>
          <div className="flex flex-col gap-1.5">
            {times.map(({ id, label, icon }) => (
              <GlassPopoverClose key={id} className="justify-start px-4" onClick={() => setPicked(id)}>
                <HugeiconsIcon icon={icon} />
                {label}
              </GlassPopoverClose>
            ))}
          </div>
        </GlassPopoverContent>
      </GlassPopover>
    </div>
  )
}
