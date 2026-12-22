import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowUp02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { GlassActionButton } from '@/components/liquid-glass'

// Los cuatro colores de la ola, de su parte trasera a su frente: profundo, vivo, claro, pálido.
const GREEN = ['#009646', '#35ba00', '#8ceb5a', '#c4ff78']

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Presiónalo: la página se inclina hacia el botón mientras corre el pago y, al terminar, un golpe
// la inclina aún más; el botón muestra su éxito (el vidrio se hincha y se vuelve verde, una
// palomita se dibuja sola) y una ola de color se abre desde debajo de él sobre toda la pantalla,
// con la página siguiente detrás.
// El botón es un GlassActionButton con `sweep`: su propia acción es el trabajo que espera la
// página (aquí un temporizador hace las veces de la petición) y `change` es lo que hace girar la
// página. Corre dentro de una transición de vista, así que la página nueva tiene que estar ahí
// cuando regrese: el botón aplica la actualización al instante.
// `from: 'center'` es un anillo que sale del botón; quítalo para una ola desde arriba de la pantalla.
// `colors` vuelve verde la ola, como se vuelve el botón: ese verde es la propia clase del botón,
// leída de su `data-state`. `icon` es la flecha de la gota, aquí apuntando hacia arriba.
// El botón no acepta una segunda presión hasta que termina el giro: de eso se encarga el giro.
// Donde no se puede reproducir nada (movimiento reducido, sin WebGL, sin transiciones de vista), la
// página simplemente cambia.
// Detrás del botón, sólo la cuadrícula fina de la demo de Button sobre el color de la propia
// página, centrada en él: DOM simple, cada celda dibuja su propia línea superior e izquierda, más
// tenue hacia el borde.
export default function Demo() {
  const [paid, setPaid] = useState(false)
  // Cambia para devolver el botón: su gota se vuelve a separar y la etiqueta regresa a la original.
  const [order, setOrder] = useState(0)
  return (
    <div className="relative isolate flex h-[22rem] w-full max-w-xl flex-col items-center justify-center gap-6 text-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      {/* Igual de alto arriba del botón que abajo, para que el botón quede en el centro de la cuadrícula. */}
      <p className="flex h-10 items-end text-4xl font-semibold tracking-tight text-neutral-900 tabular-nums dark:text-white">{paid ? 'Pagado' : '$960.00'}</p>
      <GlassActionButton
        resetKey={order}
        size="lg"
        material="tinted"
        className="bg-neutral-900 text-white transition-colors duration-300 data-[state=success]:bg-[#30d158] data-[state=success]:text-neutral-950 dark:bg-white dark:text-neutral-900 dark:data-[state=success]:bg-[#30d158] dark:data-[state=success]:text-neutral-950"
        pendingLabel="Pagando"
        successLabel="Pagado"
        onAction={() => new Promise((done) => setTimeout(done, 600))}
        icon={<HugeiconsIcon icon={ArrowUp02Icon} strokeWidth={2} />}
        sweep={{ from: 'center', colors: GREEN, change: () => setPaid(true) }}
      >
        Pagar ahora
      </GlassActionButton>
      <p className="h-10 text-sm text-neutral-600 dark:text-neutral-400">
        {paid ? (
          <button
            type="button"
            onClick={() => {
              setPaid(false)
              setOrder((n) => n + 1)
            }}
            className="cursor-pointer underline underline-offset-4 hover:text-neutral-900 dark:hover:text-white"
          >
            Volver al pedido
          </button>
        ) : (
          'Dos boletos, viernes a las 20:00'
        )}
      </p>
    </div>
  )
}
