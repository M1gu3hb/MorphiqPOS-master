import { HugeiconsIcon } from '@hugeicons/react'
import { ArchiveIcon, ArrowLeft02Icon, BellOffIcon, Clock01Icon, Delete02Icon, EllipsisIcon, Flag02Icon, MailOpenIcon, Tag01Icon } from '@hugeicons/core-free-icons'

import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass'
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Las acciones de un mensaje. Unas comparten un cuerpo de vidrio y otras van aparte: grupos
// anidados, y el exterior sólo les da espacio. El vidrio es blanco a menos que un grupo traiga
// su propio color, como el botón Atrás. Atrás y Posponer son íconos hasta que el puntero, un
// dedo o el foco del teclado están sobre ellos: entonces su palabra entra junto al ícono
// (`reveal`) y los cuerpos de al lado le hacen lugar. Archivar y Reportar muestran su palabra
// donde la fila cabe (`--glass-open`) y hacen lo mismo donde no cabe (un celular). Posponer va
// aparte, en vidrio transparente (`material="clear"`): dobla la cuadrícula, y su borde refleja el
// vidrio blanco de al lado.
// Los tres puntos van aparte y son un Menu: su vidrio crece hacia abajo hasta ser el menú y los
// puntos se van, y regresa por el mismo camino.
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
          <GlassButtonGroupItem reveal="Atrás">
            <HugeiconsIcon icon={ArrowLeft02Icon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassButtonGroup>
          <GlassButtonGroupItem reveal="Archivar" className="@min-[440px]:[--glass-open:1]">
            <HugeiconsIcon icon={ArchiveIcon} />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem reveal="Reportar" className="@min-[440px]:[--glass-open:1]">
            <HugeiconsIcon icon={Flag02Icon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassButtonGroup material="clear">
          <GlassButtonGroupItem reveal="Posponer">
            <HugeiconsIcon icon={Clock01Icon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassMenu>
          <GlassButtonGroup>
            <GlassMenuTrigger asChild>
              <GlassButtonGroupItem aria-label="Más" className="px-0">
                <HugeiconsIcon icon={EllipsisIcon} />
              </GlassButtonGroupItem>
            </GlassMenuTrigger>
          </GlassButtonGroup>
          <GlassMenuContent align="end">
            <GlassMenuItem>
              <HugeiconsIcon icon={MailOpenIcon} />
              Marcar como leído
            </GlassMenuItem>
            <GlassMenuItem>
              <HugeiconsIcon icon={Tag01Icon} />
              Agregar etiqueta
            </GlassMenuItem>
            <GlassMenuItem>
              <HugeiconsIcon icon={BellOffIcon} />
              Silenciar conversación
            </GlassMenuItem>
            <GlassMenuSeparator />
            <GlassMenuItem destructive>
              <HugeiconsIcon icon={Delete02Icon} />
              Eliminar
            </GlassMenuItem>
          </GlassMenuContent>
        </GlassMenu>
      </GlassButtonGroup>
    </div>
  )
}
