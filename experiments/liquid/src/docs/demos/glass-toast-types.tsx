import { useEffect, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { createToaster, GlassToaster } from '@/components/liquid-glass/glass-toast'

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

/** Una subida que tarda dos segundos y falla una de cada dos veces. */
let uploads = 0
const upload = () => new Promise<void>((resolve, reject) => setTimeout(++uploads % 2 ? resolve : () => reject(new Error('Error de red')), 2000))

// Cada tipo trae su propio ícono y dice cómo se anuncia el aviso: un error interrumpe al lector de
// pantalla; los demás esperan una pausa. `toast.promise` muestra un solo aviso que carga y luego se
// convierte ahí mismo en el resultado: guardado la primera vez, fallido la segunda, con una forma
// de reintentar.
// La pila queda en la parte inferior de la pantalla, en su extremo (`side`, `align`).
// Detrás de los botones, sólo la cuadrícula fina de la demo de Button sobre el color de la propia
// página, centrada en ellos: DOM simple, cada celda dibuja su propia línea superior e izquierda,
// más tenue hacia el borde.
export default function Demo() {
  const [toast] = useState(() => createToaster())
  // Los avisos se van con la demo.
  useEffect(() => () => void toast.dismiss(), [toast])
  const send = () => {
    toast.promise(upload, {
      loading: 'Subiendo fotos…',
      success: { title: 'Fotos subidas', description: '12 fotos agregadas al álbum «Viaje a Oaxaca»' },
      error: { title: 'Error al subir', description: 'Revisa tu conexión y vuelve a intentarlo.', action: { label: 'Reintentar', onAction: send } },
    })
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
      <div className="flex max-w-sm flex-wrap justify-center gap-3">
        <GlassButton onClick={() => toast.success('Cambios guardados')}>Éxito</GlassButton>
        <GlassButton onClick={() => toast.info('Hay una versión nueva', { description: 'Recarga la página para usarla.' })}>Información</GlassButton>
        <GlassButton onClick={() => toast.warning('El almacenamiento está casi lleno')}>Advertencia</GlassButton>
        <GlassButton onClick={() => toast.error('No se guardaron los cambios', { description: 'Estás sin conexión. Vuelve a conectarte e inténtalo de nuevo.' })}>Error</GlassButton>
        <GlassButton onClick={send}>Promesa</GlassButton>
      </div>
      <GlassToaster toaster={toast} side="bottom" align="end" aria-label="Notificaciones" labels={{ less: 'Mostrar menos', clear: 'Borrar' }} />
    </div>
  )
}
