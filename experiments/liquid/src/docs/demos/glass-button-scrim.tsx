import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowRight02Icon, PlayIcon } from '@hugeicons/core-free-icons'

import { GlassButton } from '@/components/liquid-glass'

// Vidrio transparente sobre color. El fondo es DOM simple: discos de color plano sobre una
// escena oscura y un velo oscuro encima. El vidrio ve ambos, y también el texto, así que los
// botones se integran a la escena.
export default function Demo() {
  return (
    <div className="relative isolate flex h-96 w-full max-w-2xl flex-col items-start justify-end overflow-hidden rounded-3xl bg-[#0b1030] p-8">
      <div aria-hidden className="absolute inset-0 -z-20">
        <span className="absolute -top-24 -left-16 size-80 rounded-full bg-[#22d3ee]" />
        <span className="absolute -top-32 right-4 size-72 rounded-full bg-[#a855f7]" />
        <span className="absolute -right-20 -bottom-28 size-96 rounded-full bg-[#ec4899]" />
        <span className="absolute -bottom-40 left-24 size-80 rounded-full bg-[#1d4ed8]" />
      </div>
      <div aria-hidden className="absolute inset-0 -z-10 bg-black/35" />
      <p className="text-xs font-semibold tracking-[0.18em] text-white/70">BACALAR · TEMPORADA DE INVIERNO</p>
      <h3 className="mt-2 max-w-sm text-4xl leading-[1.05] font-semibold tracking-tight text-white">Recorre la laguna de los siete colores</h3>
      <div className="mt-6 flex flex-wrap gap-3">
        <GlassButton size="lg" tint={0.35} icon={<HugeiconsIcon icon={ArrowRight02Icon} />}>
          Planea el viaje
        </GlassButton>
        <GlassButton size="lg" tint={0.15} icon={<HugeiconsIcon icon={PlayIcon} />} iconPosition="start">
          Mira el video
        </GlassButton>
      </div>
    </div>
  )
}
