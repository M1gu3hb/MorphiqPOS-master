import { HugeiconsIcon } from '@hugeicons/react'
import { Link02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassDialogTrigger } from '@/components/liquid-glass/glass-dialog'

const photos = ['#0a84ff', '#ff6b3d', '#ffd60a', '#30d158', '#bf5af2', '#ff375f', '#64d2ff', '#ff9f0a']

// Un álbum en un marco propio, como lo estaría la vista previa de una app. `inline` mantiene el
// diálogo y su oscurecimiento dentro del marco (la caja posicionada más cercana), y `modal="trap-focus"`
// deja utilizable la página que lo rodea. El borde del panel dobla las fotos que cubre: color plano,
// DOM simple.
// (El marco recorta en lugar de ocultar lo que se desborda: una caja que lo oculta todavía se puede
// desplazar, y mover el foco al botón la desplazaría los pocos px que su vidrio se sale de la orilla.)
export default function Demo() {
  const [copied, setCopied] = useState(false)
  return (
    <div className="relative isolate flex h-[26rem] w-full max-w-xl items-end justify-center overflow-clip rounded-[28px] bg-white pb-8 text-neutral-900 dark:bg-neutral-900 dark:text-white">
      <div aria-hidden className="absolute inset-0 -z-10 flex flex-col p-5">
        <div className="flex items-baseline justify-between px-1 pb-4">
          <span className="text-lg font-semibold tracking-tight">Oaxaca, mayo</span>
          <span className="text-sm opacity-60">8 fotos</span>
        </div>
        <div className="grid flex-1 grid-cols-4 gap-3">
          {photos.map((colour) => (
            <span key={colour} className="rounded-2xl" style={{ background: colour }} />
          ))}
        </div>
      </div>
      <GlassDialog modal="trap-focus">
        <GlassDialogTrigger size="lg" icon={<HugeiconsIcon icon={Link02Icon} />} iconPosition="start">
          {copied ? 'Enlace copiado' : 'Compartir álbum'}
        </GlassDialogTrigger>
        <GlassDialogContent inline>
          <GlassDialogTitle>Compartir este álbum</GlassDialogTitle>
          <GlassDialogDescription>Cualquier persona con el enlace puede ver las 8 fotos. Puedes desactivarlo cuando quieras.</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Ahora no</GlassDialogClose>
            <GlassDialogClose variant="solid" onClick={() => setCopied(true)}>
              Copiar enlace
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}
