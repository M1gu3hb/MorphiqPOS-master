import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react'

// Lo que se abre encima de la carta: el foco entra, `Escape` y el «atrás» del teléfono lo cierran, y al cerrar se vuelve a
// donde se estaba. Lo de abajo queda `inert` (lo pone quien arma la página).

export function useVentana(ref: RefObject<HTMLElement | null>, alCerrar: () => void) {
  useEffect(() => {
    const antes = document.activeElement
    // En «Portal QR» quien configura está tocando otra cosa: el foco se queda con él.
    if (antes && antes !== document.body && !ref.current?.closest('.p')?.contains(antes)) return
    ref.current?.focus({ preventScroll: true })
    return () => {
      if (antes instanceof HTMLElement && antes.isConnected) antes.focus({ preventScroll: true })
    }
  }, [])
  return (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    e.preventDefault()
    e.stopPropagation()
    alCerrar()
  }
}

const enHistoria = () => (typeof history.state?.portal === 'number' ? (history.state.portal as number) : 0)
/** Cada capa abierta es un paso en la historia del navegador: «atrás» cierra la de encima en vez de salirse de la carta. */
export function useAtras(capas: number, cierra: () => void) {
  const puestas = useRef(0)
  const quita = useRef(cierra)
  quita.current = cierra
  useEffect(() => {
    const oye = () => {
      if (enHistoria() >= puestas.current) return
      puestas.current = enHistoria()
      quita.current()
    }
    addEventListener('popstate', oye)
    return () => removeEventListener('popstate', oye)
  }, [])
  useEffect(() => {
    while (puestas.current < capas) history.pushState({ portal: ++puestas.current }, '')
    const sobran = puestas.current - capas
    if (sobran <= 0) return
    puestas.current = capas
    history.go(-sobran)
  }, [capas])
}
