import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'

import { momento } from '~/momentos'

import { cx, Ico } from './base'
import { enTelefono, sinJalar, useJalar } from './jalar'

// La hoja: un diálogo modal nativo (<dialog>), así que el foco queda dentro, Esc la cierra y lo de atrás
// no se puede tocar sin escribir nada de eso a mano. En pantallas anchas es un cuadro centrado (o un
// panel a la derecha con `lado`); en el teléfono sube desde abajo y se quita jalándola hacia abajo (ui/jalar.ts).

/** Un doble toque en el botón que la cierra: el segundo cae en lo que quedó debajo, y no era para eso (ms y px). */
const DOBLE_TOQUE = 350
const MISMO_LUGAR = 30
type Toque = { x: number; y: number; cuando: number }
/** Cuenta cuándo se tocó y no cuándo se atiende: con la máquina ocupada, un toque nuevo no se pierde. */
const toqueDe = (e: { clientX: number; clientY: number; timeStamp: number }): Toque => ({ x: e.clientX, y: e.clientY, cuando: e.timeStamp })
function sinSegundoToque({ x, y, cuando }: Toque) {
  const queda = cuando + DOBLE_TOQUE - performance.now()
  if (queda <= 0) return
  const traga = (e: MouseEvent) => {
    if (e.timeStamp > cuando + DOBLE_TOQUE || Math.hypot(e.clientX - x, e.clientY - y) > MISMO_LUGAR) return
    e.preventDefault()
    e.stopPropagation()
  }
  window.addEventListener('click', traga, true)
  setTimeout(() => window.removeEventListener('click', traga, true), queda)
}
/** Lo mismo donde los botones de un `paso` toman el lugar de los de antes. Lo que regresa va en el `onClickCapture` de ese lugar. */
export function useSinSegundoToque(paso: unknown) {
  const toque = useRef<Toque | null>(null)
  useLayoutEffect(() => {
    if (toque.current) sinSegundoToque(toque.current)
  }, [paso])
  return (e: Parameters<typeof toqueDe>[0]) => void (toque.current = toqueDe(e))
}

/**
 * La hoja acabó de irse. Un vidrio pinta la página con una foto: si algo se recorrió mientras la hoja se iba, la foto la trae encima y sus
 * letras se quedan en el botón. Se le avisa como si lo de atrás se hubiera deslizado, que es cuando toma otra.
 */
function alIrse(d: HTMLDialogElement) {
  void Promise.allSettled(d.getAnimations().map((a) => a.finished)).then(() => !d.open && document.body.dispatchEvent(new Event('scroll')))
}

export function Hoja({
  abierta,
  alCerrar,
  titulo,
  nota,
  lado,
  pie,
  className,
  children,
}: {
  abierta: boolean
  alCerrar: () => void
  titulo: ReactNode
  nota?: ReactNode
  /** En pantallas anchas, pegada a la derecha como un panel en vez de centrada. */
  lado?: 'derecha'
  /** Las acciones, fijas abajo. */
  pie?: ReactNode
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const toque = useRef<Toque | null>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierta && !d.open) {
      toque.current = null
      sinJalar(d)
      d.showModal()
      momento('abrir')
    } else if (!abierta && d.open) {
      d.close()
      if (toque.current) sinSegundoToque(toque.current)
      momento('cerrar')
    }
  }, [abierta])
  useJalar(ref, true, { cierra: alCerrar, puede: enTelefono, abierta: () => !!ref.current?.open })

  return (
    <dialog
      ref={ref}
      className={cx('a-dialogo', className)}
      data-lado={lado}
      aria-labelledby={`${id}-t`}
      aria-describedby={nota ? `${id}-n` : undefined}
      onClose={(e) => (alCerrar(), alIrse(e.currentTarget))}
      onClickCapture={(e) => (toque.current = toqueDe(e))}
      // Tocar fuera: el fondo oscurecido es el propio <dialog>; la caja lo llena por dentro.
      onClick={(e) => e.target === e.currentTarget && alCerrar()}
    >
      <div className="a-dialogo-caja">
        <header data-asa="" className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 sm:px-7">
          <div className="min-w-0">
            <h2 id={`${id}-t`} className="text-[1.5rem] leading-tight font-light tracking-[-0.03em] text-balance">
              {titulo}
            </h2>
            {nota && <p id={`${id}-n`} className="a-etiqueta mt-1.5 text-pretty">{nota}</p>}
          </div>
          <button type="button" className="a-redondo" aria-label="Cerrar" onClick={alCerrar}>
            <Ico icon={Cancel01Icon} size={18} />
          </button>
        </header>
        <div className="a-desliza min-h-0 flex-1 px-6 pb-6 sm:px-7">{children}</div>
        {pie && <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-raya px-6 py-4 sm:px-7">{pie}</footer>}
      </div>
    </dialog>
  )
}
