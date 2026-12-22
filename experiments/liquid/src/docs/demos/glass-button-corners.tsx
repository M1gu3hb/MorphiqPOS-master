import { HugeiconsIcon } from '@hugeicons/react'
import { PlusIcon } from '@hugeicons/core-free-icons'

import { GlassButton } from '@/components/liquid-glass'

// El vidrio toma las esquinas del propio botón: agrega una clase `rounded-*` y la lente
// la sigue. Unas líneas finas muestran cómo dobla a lo largo de los lados rectos y
// alrededor de cada esquina.
export default function Demo() {
  return (
    <div className="relative isolate flex h-72 w-full max-w-2xl flex-wrap items-center justify-center gap-4 overflow-hidden rounded-3xl">
      <div aria-hidden className="absolute inset-0 -z-10 flex flex-col justify-between">
        {Array.from({ length: 33 }, (_, i) => (
          <span key={i} className="h-px bg-black/10 dark:bg-white/10" />
        ))}
      </div>
      <GlassButton size="xl" tint={0.3} className="rounded-2xl" icon={<HugeiconsIcon icon={PlusIcon} />} iconPosition="start">
        Nuevo proyecto
      </GlassButton>
      <GlassButton size="xl" material="tinted" className="rounded-2xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
        Abrir
      </GlassButton>
    </div>
  )
}
