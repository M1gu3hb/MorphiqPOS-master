import { HugeiconsIcon } from '@hugeicons/react'
import { Mail01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { createToaster, GlassToast, GlassToastAction, GlassToastDescription, GlassToastTitle, GlassToaster } from '@/components/liquid-glass/glass-toast'

type Sender = { initials: string; color: string }

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

const MESSAGES = [
  { title: 'Ximena Garza', description: '¿Puedes revisar el borrador antes del mediodía?', data: { initials: 'XG', color: '#2563eb' } },
  { title: 'Mariana López', description: 'La factura salió esta mañana.', data: { initials: 'ML', color: '#db2777' } },
  { title: 'Tomás Reyes', description: '¿Comemos a las dos? En el lugar de siempre.', data: { initials: 'TR', color: '#059669' } },
]

// Un aviso propio: los hijos del contenedor de avisos dibujan cada aviso, y todo lo demás que
// necesite llega en `data`. Aquí cada mensaje lleva a su remitente, dibujado como un disco de
// color plano antes del texto, y la pila queda en la parte inferior de la pantalla, al centro:
// ahí es hacia donde se inclina la página. Desliza un mensaje hacia abajo para descartarlo.
// Detrás del botón, sólo la cuadrícula fina de la demo de Button sobre el color de la propia
// página, centrada en él: DOM simple, cada celda dibuja su propia línea superior e izquierda, más
// tenue hacia el borde.
export default function Demo() {
  const [toast] = useState(() => createToaster({ duration: 8000 }))
  const [replied, setReplied] = useState('')
  const count = useRef(0)
  // Los avisos se van con la demo.
  useEffect(() => () => void toast.dismiss(), [toast])
  const receive = () => {
    const message = MESSAGES[count.current++ % MESSAGES.length]
    toast({ ...message, action: { label: 'Responder', onAction: () => setReplied(message.title) } })
  }
  return (
    <div className="relative isolate flex h-[22rem] w-full max-w-xl flex-col items-center justify-center gap-4">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassButton size="lg" icon={<HugeiconsIcon icon={Mail01Icon} />} iconPosition="start" onClick={receive}>
        Mensaje nuevo
      </GlassButton>
      <p aria-live="polite" className="h-5 text-sm text-neutral-500 dark:text-neutral-400">
        {replied && `Respondiendo a ${replied}`}
      </p>
      <GlassToaster toaster={toast} side="bottom" align="center" aria-label="Mensajes" labels={{ less: 'Mostrar menos', clear: 'Borrar' }}>
        {(item) => {
          const sender = item.data as Sender
          return (
            <GlassToast
              icon={
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: sender.color }}>
                  {sender.initials}
                </span>
              }
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <GlassToastTitle />
                <GlassToastDescription />
              </div>
              <GlassToastAction />
            </GlassToast>
          )
        }}
      </GlassToaster>
    </div>
  )
}
