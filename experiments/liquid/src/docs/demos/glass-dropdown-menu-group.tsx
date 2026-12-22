import { HugeiconsIcon } from '@hugeicons/react'
import { ArchiveIcon, ArrowLeft02Icon, BellOffIcon, Clock01Icon, Delete02Icon, EllipsisIcon, Flag02Icon, MailOpenIcon, Tag01Icon } from '@hugeicons/core-free-icons'

import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass'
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

// Las acciones de un mensaje. Unas comparten un cuerpo de vidrio y otras van aparte: grupos
// anidados, y el exterior sólo les da espacio. El vidrio es blanco a menos que un grupo traiga
// su propio color, como el botón Atrás. Posponer va aparte, en vidrio transparente
// (`material="clear"`): dobla la cuadrícula, y su borde refleja el vidrio blanco de al lado. Los
// tres puntos van aparte y se despliegan en un menú que se asienta a su alrededor.
// Donde la fila no cabría (un celular), las etiquetas se hacen a un lado y los íconos la sostienen.
// Apunta a un cuerpo y se hincha; presiónalo y crece. Detrás de ellos, la cuadrícula fina de la
// demo de Button sobre el color de la propia página, centrada en el vidrio: DOM simple, cada
// celda dibuja su propia línea superior e izquierda, más tenue hacia el borde.
export default function Demo() {
  return (
    <div className="@container relative isolate flex h-72 w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassButtonGroup aria-label="Mensaje">
        <GlassButtonGroup className="bg-neutral-900 text-white">
          <GlassButtonGroupItem aria-label="Atrás" className="px-0">
            <HugeiconsIcon icon={ArrowLeft02Icon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassButtonGroup>
          <GlassButtonGroupItem className="@max-[440px]:px-0">
            <HugeiconsIcon icon={ArchiveIcon} />
            <span className="@max-[440px]:sr-only">Archivar</span>
          </GlassButtonGroupItem>
          <GlassButtonGroupItem className="@max-[440px]:px-0">
            <HugeiconsIcon icon={Flag02Icon} />
            <span className="@max-[440px]:sr-only">Reportar</span>
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassButtonGroup material="clear">
          <GlassButtonGroupItem className="@max-[440px]:px-0">
            <HugeiconsIcon icon={Clock01Icon} />
            <span className="@max-[440px]:sr-only">Posponer</span>
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassDropdownMenu over="center">
          <GlassButtonGroup>
            <GlassDropdownMenuTrigger asChild>
              <GlassButtonGroupItem aria-label="Más" className="px-0">
                <HugeiconsIcon icon={EllipsisIcon} />
              </GlassButtonGroupItem>
            </GlassDropdownMenuTrigger>
          </GlassButtonGroup>
          <GlassDropdownMenuContent>
            <GlassDropdownMenuItem>
              <HugeiconsIcon icon={MailOpenIcon} />
              Marcar como leído
            </GlassDropdownMenuItem>
            <GlassDropdownMenuItem>
              <HugeiconsIcon icon={Tag01Icon} />
              Agregar etiqueta
            </GlassDropdownMenuItem>
            <GlassDropdownMenuItem>
              <HugeiconsIcon icon={BellOffIcon} />
              Silenciar conversación
            </GlassDropdownMenuItem>
            <GlassDropdownMenuSeparator />
            <GlassDropdownMenuItem destructive>
              <HugeiconsIcon icon={Delete02Icon} />
              Eliminar
            </GlassDropdownMenuItem>
          </GlassDropdownMenuContent>
        </GlassDropdownMenu>
      </GlassButtonGroup>
    </div>
  )
}
