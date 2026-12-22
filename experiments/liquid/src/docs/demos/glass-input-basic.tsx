import { Field, FieldLabel } from '@ui-sdk/react/field'
import { HugeiconsIcon } from '@hugeicons/react'
import { Mail01Icon } from '@hugeicons/core-free-icons'
import { useLayoutEffect, useRef, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassInput, GlassInputError } from '@/components/liquid-glass/glass-input'
import { followGlass } from '@/components/liquid-glass/glass-layer'

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Presiona Suscribirse con el campo vacío, o con «ximena»: el Field se sacude y el mensaje aparece
// debajo, subiendo, y dos segundos después sube y se va. Aquí el campo no tiene botón de borrar
// (`clearable={false}`): Suscribirse, a su lado, es lo único que hay que presionar.
// En un celular el botón va debajo del campo, al centro y tan ancho como su palabra, y baja para
// dejarle paso al mensaje mientras se muestra (`onShownChange`); al vidrio se le avisa que se mueve (`followGlass`).
// El botón es vidrio teñido con el azul de sistema de Apple, el único color de la página.
// Detrás, sólo la cuadrícula fina de la demo de Button sobre el color de la propia página, centrada
// en el campo (se queda quieta mientras el Field se sacude): DOM simple, cada celda dibuja su propia
// línea superior e izquierda, más tenue hacia el borde.
const Grid = () => (
  <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
    {Array.from({ length: COLS * ROWS }, (_, i) => (
      <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
        <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
        <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
      </span>
    ))}
  </div>
)

export default function Demo() {
  const [subscribed, setSubscribed] = useState('')
  // Qué píldora de mensaje se muestra: el botón hace lugar mientras se muestre cualquiera de las dos.
  const [missing, setMissing] = useState(false)
  const [mismatch, setMismatch] = useState(false)
  const room = missing || mismatch
  const slot = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (slot.current) followGlass(slot.current)
  }, [room])
  return (
    <div className="relative isolate flex h-[24rem] w-full max-w-xl items-center justify-center">
      {/* El campo y su botón en una sola fila, de la misma altura (los dos `lg`, 48 px) (uno debajo del otro en un celular). La
          etiqueta de arriba del campo y el mensaje de abajo se colocan fuera de sus bordes, así que la fila
          la acomodan sólo esos dos. */}
      <form
        className="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-center"
        onSubmit={(event) => {
          event.preventDefault()
          setSubscribed(String(new FormData(event.currentTarget).get('email')))
        }}
      >
        <div className="relative min-w-0 sm:flex-1">
          <Grid />
          {/* Relativo: la etiqueta y el mensaje se colocan respecto al Field, que es lo que se sacude. */}
          <Field name="email" className="relative">
            <FieldLabel className="absolute bottom-full mb-2 px-4 text-sm font-medium text-neutral-900 dark:text-white">Correo electrónico</FieldLabel>
            <GlassInput
              size="lg"
              type="email"
              required
              autoComplete="email"
              placeholder="tu@ejemplo.com"
              clearable={false}
              start={<HugeiconsIcon icon={Mail01Icon} />}
              onValueChange={() => setSubscribed('')}
              className="w-full"
            />
            <div className="absolute inset-x-0 top-full mt-2">
              <GlassInputError match="valueMissing" onShownChange={setMissing}>
                Ingresa tu correo electrónico.
              </GlassInputError>
              <GlassInputError match="typeMismatch" onShownChange={setMismatch}>
                Ingresa un correo electrónico válido.
              </GlassInputError>
            </div>
          </Field>
        </div>
        {/* Se mueve con un transform, así que el campo de arriba se queda donde está: baja lo que mide
            el mensaje más sus espacios (12 + 32 px) mientras se muestra uno, sólo en un celular. */}
        <div
          ref={slot}
          className={`max-sm:self-center transition-transform duration-[250ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${room ? 'max-sm:translate-y-11' : ''}`}
        >
          <GlassButton type="submit" size="lg" material="tinted" className="bg-[#007AFF] text-white dark:bg-[#0A84FF]">
            {subscribed ? 'Suscrito' : 'Suscribirse'}
          </GlassButton>
        </div>
      </form>
    </div>
  )
}
