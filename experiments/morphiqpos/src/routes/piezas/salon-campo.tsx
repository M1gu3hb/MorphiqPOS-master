import { useRef, type CSSProperties } from 'react'

import { MAX_LETRAS } from '~/data/mapa'

import { callarToque } from './salon-dedo'

/**
 * Un nombre que se escribe en su lugar: en la mesa, en la pestaña o en la ficha. Entrar o salir de él lo guarda; Esc lo deja
 * como estaba. Si no se pudo guardar se queda abierto, con lo escrito, aunque se haya tocado otra cosa.
 */
export function CampoNombre({ de, etiqueta, mal, alEscribir, alGuardar, alCancelar, className, style, ref: afuera }: { /** Como se llama ahora. */ de: string; etiqueta: string; mal?: boolean; alEscribir: (texto: string) => void; alGuardar: (texto: string) => boolean; alCancelar: () => void; className?: string; style?: CSSProperties; ref?: (el: HTMLInputElement | null) => void }) {
  const cerrado = useRef(false)
  /** Contesta si el campo se cierra. */
  const guardar = (texto: string) => {
    if (cerrado.current) return true
    // Al cerrarse pierde el foco: que no se guarde dos veces.
    cerrado.current = true
    if (texto.trim() === de) alCancelar()
    else cerrado.current = alGuardar(texto)
    return cerrado.current
  }
  return (
    <input
      ref={afuera}
      autoFocus
      autoComplete="off"
      autoCapitalize="sentences"
      enterKeyHint="done"
      maxLength={MAX_LETRAS}
      aria-label={etiqueta}
      aria-invalid={mal || undefined}
      data-mal={mal ? '' : undefined}
      className={className}
      style={style}
      defaultValue={de}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => alEscribir(e.currentTarget.value)}
      onBlur={(e) => {
        if (!guardar(e.currentTarget.value)) callarToque()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          guardar(e.currentTarget.value)
        }
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        cerrado.current = true
        alCancelar()
      }}
    />
  )
}
