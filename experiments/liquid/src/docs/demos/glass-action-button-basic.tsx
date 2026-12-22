import { HugeiconsIcon } from '@hugeicons/react'
import { RotateCcwIcon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { GlassActionButton } from '@/components/liquid-glass'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// La ola en azul: profundo, vivo, claro y pálido, en el orden en que los lee `colors`.
const BLUE = ['#0b3fb8', '#0a6cff', '#5aa9ff', '#d6e9ff']

// Presiónalo: la gota de la flecha se funde con el botón y se queda fundida.
// «Empezar de nuevo» cambia `resetKey`: la gota se vuelve a separar y la etiqueta regresa a la
// original. Cada etiqueta nueva entra letra por letra.
// `sweep` es para la única acción que cambia toda la pantalla: la página se inclina hacia el
// botón mientras corre el despliegue y, con el éxito, la ola se abre como un anillo desde el botón
// (`from: 'center'`) con los ajustes propios del kit, sólo con sus colores cambiados a azul (`colors`).
// Dale también `change` para hacer girar la página detrás de la ola; quita `sweep` para una acción normal.
export default function Demo() {
  const [run, setRun] = useState(0)
  return (
    <div className="flex flex-col items-center gap-6">
      <GlassActionButton
        resetKey={run}
        size="lg"
        material="tinted"
        className="bg-[#0a6cff] text-white"
        pendingLabel="Desplegando"
        successLabel="Desplegado"
        onAction={() => wait(1400)}
        sweep={{ from: 'center', colors: BLUE }}
      >
        Desplegar en producción
      </GlassActionButton>
      <button
        type="button"
        onClick={() => setRun((n) => n + 1)}
        className="flex cursor-pointer items-center gap-1.5 text-sm text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
      >
        <HugeiconsIcon icon={RotateCcwIcon} className="size-3.5" />
        Empezar de nuevo
      </button>
    </div>
  )
}
