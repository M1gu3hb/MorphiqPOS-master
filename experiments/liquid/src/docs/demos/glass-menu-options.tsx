import { HugeiconsIcon } from '@hugeicons/react'
import { SlidersHorizontalIcon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import {
  GlassMenu,
  GlassMenuCheckboxItem,
  GlassMenuContent,
  GlassMenuGroup,
  GlassMenuItem,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuShortcut,
  GlassMenuTrigger,
} from '@/components/liquid-glass/glass-menu'

const COLS = 13
const ROWS = 11

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Un menú de vista: opciones que quedan encendidas (elementos de casilla), una elección entre
// pocas (elementos de opción), una etiqueta sobre cada grupo y un atajo al final de una acción.
// Marcar una opción mantiene el menú abierto; la acción lo cierra.
export default function Demo() {
  const [sidebar, setSidebar] = useState(true)
  const [preview, setPreview] = useState(false)
  const [sort, setSort] = useState('name')
  return (
    <div className="relative isolate flex h-[32rem] w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassMenu>
        <GlassMenuTrigger>
          <HugeiconsIcon icon={SlidersHorizontalIcon} />
          Vista
        </GlassMenuTrigger>
        <GlassMenuContent align="center" className="min-w-56">
          <GlassMenuGroup>
            <GlassMenuLabel>Mostrar</GlassMenuLabel>
            <GlassMenuCheckboxItem value="sidebar" checked={sidebar} onCheckedChange={setSidebar}>
              Barra lateral
            </GlassMenuCheckboxItem>
            <GlassMenuCheckboxItem value="preview" checked={preview} onCheckedChange={setPreview}>
              Vista previa
            </GlassMenuCheckboxItem>
          </GlassMenuGroup>
          <GlassMenuSeparator />
          <GlassMenuGroup>
            <GlassMenuLabel>Ordenar por</GlassMenuLabel>
            <GlassMenuRadioGroup value={sort} onValueChange={setSort}>
              <GlassMenuRadioItem value="name">Nombre</GlassMenuRadioItem>
              <GlassMenuRadioItem value="date">Fecha de modificación</GlassMenuRadioItem>
              <GlassMenuRadioItem value="size">Tamaño</GlassMenuRadioItem>
            </GlassMenuRadioGroup>
          </GlassMenuGroup>
          <GlassMenuSeparator />
          <GlassMenuItem shortcut="Mod+R">
            Actualizar
            <GlassMenuShortcut />
          </GlassMenuItem>
        </GlassMenuContent>
      </GlassMenu>
    </div>
  )
}
