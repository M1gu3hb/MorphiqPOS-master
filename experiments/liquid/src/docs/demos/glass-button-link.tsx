import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowRight02Icon } from '@hugeicons/core-free-icons'

import { GlassButton } from '@/components/liquid-glass'

// `asChild` pone el vidrio en tu propio elemento. Lo mismo funciona con un
// <Link> de Next.js o de TanStack Router: sigue siendo un enlace de verdad, con
// su propia navegación.
export default function Demo() {
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <div>
        <p className="text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">Empieza a construir</p>
        <p className="mt-2 text-base text-neutral-600 dark:text-neutral-400">Todo lo que necesitas está en la documentación.</p>
      </div>
      <GlassButton asChild material="tinted" size="lg" icon={<HugeiconsIcon icon={ArrowRight02Icon} />} className="bg-violet-600 text-white">
        <a href="/docs">Lee la documentación</a>
      </GlassButton>
    </div>
  )
}
