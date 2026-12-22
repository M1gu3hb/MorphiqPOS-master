import { useCallback, useEffect, useRef, useState } from 'react'

// El guion de un cobro continuo: una lista de «a los tantos ms, esta fase». Cada fase es un `data-fase` en la
// escena y el CSS hace el resto (transiciones con los resortes de tokens, sólo transform / opacity / clip-path):
// nada corre por cuadro desde JS. Los temporizadores se limpian al salir de la pantalla.

export type Fase =
  /** Sin secuencia: la pantalla de siempre. */
  | 'reposo'
  /** Entran los actores (la tarjeta se acerca a la terminal, caen los billetes, aparece el aro). */
  | 'entra'
  /** Esperando: ondas NFC, aro que respira. */
  | 'espera'
  /** Sólo efectivo: se cuenta el cambio y salen los billetes y monedas. */
  | 'cambio'
  /** Todo se pliega en una palomita. */
  | 'pliega'
  /** La palomita ya está trazada; breve pausa. */
  | 'listo'
  /** El resto de la pantalla se desvanece; sigue el recibo. */
  | 'sale'

export type Paso = readonly [ms: number, accion: Fase | (() => void)]

/** Corre un guion: `correr([[0, 'entra'], [650, 'espera'], [2100, alFinal]])`. */
export function useGuion() {
  const [fase, setFase] = useState<Fase>('reposo')
  const reloj = useRef<number[]>([])
  const parar = useCallback(() => {
    for (const t of reloj.current) window.clearTimeout(t)
    reloj.current = []
  }, [])
  useEffect(() => parar, [parar])
  const correr = useCallback(
    (pasos: readonly Paso[]) => {
      parar()
      for (const [ms, accion] of pasos) {
        if (ms <= 0 && typeof accion !== 'function') {
          setFase(accion)
          continue
        }
        reloj.current.push(window.setTimeout(() => (typeof accion === 'function' ? accion() : setFase(accion)), ms))
      }
    },
    [parar],
  )
  const reiniciar = useCallback(() => {
    parar()
    setFase('reposo')
  }, [parar])
  return { fase, correr, reiniciar }
}
