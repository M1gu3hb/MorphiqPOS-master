import { HugeiconsIcon } from '@hugeicons/react'
import { Notification01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { createToaster, GlassToaster } from '@/components/liquid-glass/glass-toast'

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

const NEWS = [
  { title: 'Evento creado', description: 'Viernes 12 de junio a las 10:00', action: 'Deshacer' },
  { title: 'Mensaje enviado', description: 'A todo el equipo de diseño', action: 'Deshacer' },
  { title: 'Ximena se unió al tablero', description: 'Puede editar el plan de lanzamiento', action: 'Abrir' },
  { title: 'Factura enviada', description: 'Mariana López · $4,250.00', action: 'Ver' },
]

// Presiónalo: en la esquina superior derecha de la pantalla la página se inclina, un aviso surge
// de ahí y una onda se expande cuando la página se suelta. Presiónalo otra vez y los avisos se
// apilan detrás del más reciente. Presiona la pila y se abre en una lista bajo su encabezado:
// «Mostrar menos» la vuelve a plegar, y la cruz se abre en «Borrar» bajo el puntero. Desliza un
// aviso hacia arriba o hacia la derecha, ciérralo desde su esquina o espera: cada uno se va solo
// después de cinco segundos.
// El contenedor de avisos de aquí es propio de la demo (`createToaster`), así que sus avisos no se
// mezclan con los de la página. En una app, coloca `<GlassToaster />` una sola vez y llama a
// `toast()` desde cualquier parte.
// El kit trae en inglés las palabras de los botones del encabezado y el nombre de la región:
// `labels` y `aria-label` los ponen en el idioma de la página.
// Detrás del botón, sólo la cuadrícula fina de la demo de Button sobre el color de la propia
// página, centrada en él: DOM simple, cada celda dibuja su propia línea superior e izquierda, más
// tenue hacia el borde.
export default function Demo() {
  const [toast] = useState(() => createToaster())
  const count = useRef(0)
  // Los avisos se van con la demo.
  useEffect(() => () => void toast.dismiss(), [toast])
  const notify = () => {
    const news = NEWS[count.current++ % NEWS.length]
    toast(news.title, { description: news.description, action: { label: news.action } })
  }
  return (
    <div className="relative isolate flex h-[22rem] w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassButton size="lg" icon={<HugeiconsIcon icon={Notification01Icon} />} iconPosition="start" onClick={notify}>
        Notificar
      </GlassButton>
      <GlassToaster toaster={toast} title="Notificaciones" aria-label="Notificaciones" labels={{ less: 'Mostrar menos', clear: 'Borrar' }} />
    </div>
  )
}
