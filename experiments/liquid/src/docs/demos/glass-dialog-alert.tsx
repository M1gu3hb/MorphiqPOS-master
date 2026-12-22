import { HugeiconsIcon } from '@hugeicons/react'
import { Delete02Icon, RotateCcwIcon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { Checkbox } from '@/components/liquid-glass/controls/Checkbox'
import { createConfirm, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogIcon, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Una pregunta que hay que responder antes de borrar nada. `alert` convierte el diálogo en un
// diálogo de alerta: presionar afuera no lo cierra, y el foco empieza en Cancelar, la respuesta que
// no pierde nada. Se pregunta desde el código: `ask()` abre el diálogo de abajo y se resuelve en `true`
// sólo cuando lo cerró la parte Close con `value="confirm"`; Cancelar y Esc se resuelven en `false`.
// Escrito como piden las pautas de Apple: el título dice qué va a pasar, el mensaje sólo lo que el
// título no puede decir, y las respuestas son verbos. Vaciar la papelera es lo que el visitante se
// propuso hacer, así que la respuesta que lo hace es la acción principal, no una roja. Una alerta que
// aparece cada vez ofrece dejar de preguntar: con la casilla marcada, la siguiente presión vacía la
// papelera de inmediato.
// Detrás del botón, sólo la cuadrícula fina de la demo de Button sobre el color de la propia
// página, centrada en él: DOM simple, cada celda dibuja su propia línea superior e izquierda, más
// tenue hacia el borde.
export default function Demo() {
  const [ask] = useState(() => createConfirm())
  const [emptied, setEmptied] = useState(false)
  const [suppress, setSuppress] = useState(false)
  // Se lee cuando ya llegó la respuesta: la casilla se marca mientras la pregunta está abierta.
  const suppressed = useRef(false)
  suppressed.current = suppress
  const [asking, setAsking] = useState(true)
  const empty = async () => {
    if (!asking) return setEmptied(true)
    if (!(await ask())) return
    setEmptied(true)
    if (suppressed.current) setAsking(false)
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
      {emptied ? (
        <GlassButton size="lg" icon={<HugeiconsIcon icon={RotateCcwIcon} />} iconPosition="start" onClick={() => setEmptied(false)}>
          Regresarlos
        </GlassButton>
      ) : (
        <GlassButton size="lg" icon={<HugeiconsIcon icon={Delete02Icon} />} iconPosition="start" onClick={() => void empty()}>
          Vaciar papelera
        </GlassButton>
      )}
      <GlassDialog alert controller={ask.controller}>
        <GlassDialogContent>
          <GlassDialogIcon>
            <HugeiconsIcon icon={Delete02Icon} />
          </GlassDialogIcon>
          <GlassDialogTitle>¿Vaciar la papelera?</GlassDialogTitle>
          <GlassDialogDescription>Tres tableros se borrarán para siempre. Esta acción no se puede deshacer.</GlassDialogDescription>
          {/* La casilla se apoya en la línea de la etiqueta y cerca de ella: 2 px más abajo, a 8 px de las palabras. */}
          <div className="flex [&>div]:gap-2 [&_[role=checkbox]]:translate-y-0.5">
            <Checkbox label="No volver a preguntar" size="sm" checked={suppress} onChange={setSuppress} />
          </div>
          <GlassDialogFooter>
            <GlassDialogClose>Cancelar</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              Vaciar papelera
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}
