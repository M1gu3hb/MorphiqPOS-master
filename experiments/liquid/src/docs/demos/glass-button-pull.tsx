import { HugeiconsIcon } from '@hugeicons/react'
import { Mic01Icon, PlusIcon } from '@hugeicons/core-free-icons'

import { GlassButton } from '@/components/liquid-glass'

const TICKS = 61

// Mantén presionado un botón y arrastra el puntero lejos de él (`pull`, activado por defecto).
// El botón lo sigue un poco, como sujeto por una liga, se estira a lo largo del arrastre, se
// adelgaza a lo ancho y regresa como un gel al soltarlo. Los redondos son pequeños, así que siguen
// desde el punto exacto donde presionaste; el ancho espera a que el puntero rebase su borde.
// Detrás, una regla para medir el estiramiento: DOM simple, una línea fina por marca, más tenue
// hacia los extremos.
export default function Demo() {
  return (
    <div className="relative isolate flex h-72 w-full max-w-xl items-center justify-center gap-4 overflow-hidden">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-[7px]">
        {Array.from({ length: TICKS }, (_, i) => (
          <span
            key={i}
            className={`w-px bg-black/15 dark:bg-white/15 ${i % 10 === 0 ? 'h-28' : i % 5 === 0 ? 'h-20' : 'h-10'}`}
            style={{ opacity: Math.min(1, (1 - Math.abs(i - (TICKS - 1) / 2) / ((TICKS - 1) / 2)) / 0.4) }}
          />
        ))}
      </div>
      <GlassButton size="lg" tint={0.2} aria-label="Agregar" className="w-12 !px-0">
        <HugeiconsIcon icon={PlusIcon} />
      </GlassButton>
      <GlassButton size="lg" tint={0.2}>
        Presiona y arrastra
      </GlassButton>
      <GlassButton size="lg" material="tinted" aria-label="Grabar" className="w-12 bg-neutral-900 !px-0 text-white dark:bg-white dark:text-neutral-900">
        <HugeiconsIcon icon={Mic01Icon} />
      </GlassButton>
    </div>
  )
}
