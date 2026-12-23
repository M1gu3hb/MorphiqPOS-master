import { ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { useRef, type ReactNode } from 'react'

import { Ico } from './base'
import { useVentana } from './ventana'

/** Una pantalla completa encima de la carta: su título, su contenido y lo que se hace con ella. */
export function Vista({ cual, titulo, cabeza, dicho, pie, alCerrar, children }: { cual: 'mesa' | 'cuenta' | 'buscar'; titulo: string; /** En lugar del título a la vista. */ cabeza?: ReactNode; dicho: string | null; pie?: ReactNode; alCerrar: () => void; children: ReactNode }) {
  const caja = useRef<HTMLElement>(null)
  const teclas = useVentana(caja, alCerrar)
  return (
    <main className="p-vista" data-vista={cual} aria-label={titulo} tabIndex={-1} ref={caja} onKeyDown={teclas}>
      {cabeza ?? (
        <header className="p-vista-cab">
          <h2>{titulo}</h2>
          <button type="button" className="p-cierra" aria-label="Volver a la carta" onClick={alCerrar}>
            <Ico icon={ArrowDown01Icon} size={22} />
          </button>
        </header>
      )}
      <div className="p-vista-rollo">{children}</div>
      <p className="p-dicho" data-suelto="" role="status">
        {dicho}
      </p>
      {pie}
    </main>
  )
}
