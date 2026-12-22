import { HugeiconsIcon } from '@hugeicons/react'
import { ChevronDownIcon, CopyIcon, Delete02Icon, PencilIcon, Share08Icon } from '@hugeicons/core-free-icons'

import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from '@/components/liquid-glass/glass-dropdown-menu'

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Sin `over`: la lista brota de todo el botón, un cuello se estira entre ambos y se rompe, y
// las acciones llegan una por una. Ciérralo y el mismo movimiento se reproduce al revés.
export default function Demo() {
  return (
    <div className="relative isolate flex h-96 w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassDropdownMenu>
        <GlassDropdownMenuTrigger className="h-12 px-6 text-[15px]">
          Acciones
          <HugeiconsIcon icon={ChevronDownIcon} className="opacity-60" />
        </GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent>
          <GlassDropdownMenuItem>
            <HugeiconsIcon icon={PencilIcon} />
            Cambiar nombre
          </GlassDropdownMenuItem>
          <GlassDropdownMenuItem>
            <HugeiconsIcon icon={CopyIcon} />
            Duplicar
          </GlassDropdownMenuItem>
          <GlassDropdownMenuItem>
            <HugeiconsIcon icon={Share08Icon} />
            Compartir
          </GlassDropdownMenuItem>
          <GlassDropdownMenuSeparator />
          <GlassDropdownMenuItem destructive>
            <HugeiconsIcon icon={Delete02Icon} />
            Eliminar
          </GlassDropdownMenuItem>
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>
    </div>
  )
}
