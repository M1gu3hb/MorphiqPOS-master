import { HugeiconsIcon } from '@hugeicons/react'
import { PlusIcon } from '@hugeicons/core-free-icons'

import { GlassActionButton } from '@/components/liquid-glass'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Izquierda: `resetAfter` vuelve a separar la gota después de un éxito.
// Derecha: una acción rechazada la separa de inmediato, `errorLabel` lo dice hasta la siguiente
// presión, y `onActionError` recibe el error.
export default function Demo() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-5">
      <GlassActionButton
        size="lg"
        material="tinted"
        className="bg-blue-600 text-white"
        icon={<HugeiconsIcon icon={PlusIcon} />}
        pendingLabel="Agregando"
        successLabel="Agregado"
        resetAfter={2400}
        onAction={() => wait(900)}
      >
        Agregar al carrito
      </GlassActionButton>
      <GlassActionButton
        size="lg"
        material="tinted"
        className="bg-rose-600 text-white"
        pendingLabel="Enviando"
        errorLabel="No se envió, reintenta"
        onAction={() => wait(900).then(() => Promise.reject(new Error('Sin conexión')))}
        onActionError={(error) => console.warn(error)}
      >
        Enviar (falla)
      </GlassActionButton>
    </div>
  )
}
