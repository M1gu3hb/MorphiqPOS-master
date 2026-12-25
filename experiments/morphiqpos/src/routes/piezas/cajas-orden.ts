import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'

import { momento } from '~/momentos'
import type { CajaViva } from '~/site/reglas-caja'
import { usePrefs } from '~/site/prefs'
import { alMantener } from '~/ui/mantener'

// ORDENAR LAS CAJAS: con el lápiz o el ratón se jala de los puntitos (con el dedo, dejándolo quieto un momento); con el teclado, flechas arriba y abajo. El
// renglón se levanta y los demás le hacen lugar; la lista cambia una sola vez, al soltarlo. Esc lo regresa.

type Renglon = { arriba: number; alto: number }
type Arrastre = { id: string; de: number; a: number; dy: number; renglones: readonly Renglon[] }

/** En qué lugar queda: pasa al siguiente cuando su orilla llega a la mitad de ese renglón. */
function lugarDe(renglones: readonly Renglon[], de: number, dy: number) {
  const { arriba, alto } = renglones[de]!
  const medio = (r: Renglon) => r.arriba + r.alto / 2
  const pasadas = renglones.filter((r, i) => i > de && arriba + alto + dy > medio(r)).length
  const subidas = renglones.filter((r, i) => i < de && arriba + dy < medio(r)).length
  return de + pasadas - subidas
}
/** Lo que se corre para quedar en su lugar nuevo. */
const corrido = ({ renglones, de, a }: Arrastre) => renglones.reduce((s, r, i) => s + (i > de && i <= a ? r.alto : i < de && i >= a ? -r.alto : 0), 0)

const TARDA = 200

/** Sirve para cualquier lista de renglones con `data-caja`: también para las secciones del portal. */
export function useOrdenDe<C extends { id: string }>(lista: RefObject<HTMLUListElement | null>, cajas: readonly C[], alMover: (c: C, a: number) => void) {
  const { version, movimiento } = usePrefs()
  const [arrastre, setArrastre] = useState<Arrastre | null>(null)
  const desde = useRef(0)
  const renglon = (id: string) => lista.current?.querySelector<HTMLElement>(`[data-caja="${id}"]`)

  /** Se suelta: del punto donde iba, a su lugar. */
  const acomoda = (id: string, falta: number) => {
    const quieto = version === 'ligera' || movimiento === 'calma' || matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!falta || quieto) return
    requestAnimationFrame(() => renglon(id)?.animate([{ transform: `translateY(${falta}px)` }, { transform: 'none' }], { duration: TARDA, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }))
  }
  const suelta = (seQueda: boolean) => {
    if (!arrastre) return
    const { id, de, a, dy } = arrastre
    setArrastre(null)
    const c = cajas.find((x) => x.id === id)
    if (seQueda && c && a !== de) {
      alMover(c, a)
      acomoda(id, dy - corrido(arrastre))
    } else acomoda(id, dy)
  }

  const olvida = useRef(() => {})
  olvida.current = () => suelta(false)
  const llevando = arrastre !== null
  useEffect(() => {
    if (!llevando) return
    const tecla = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      olvida.current()
    }
    addEventListener('keydown', tecla, true)
    return () => removeEventListener('keydown', tecla, true)
  }, [llevando])

  /** Lo que lleva el botón de los puntitos de cada caja. */
  const asa = (c: C, i: number) => ({
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (e.button !== 0 || arrastre) return
      const { clientY } = e
      alMantener(e.currentTarget, e, () => {
        const renglones = cajas.map((x): Renglon => {
          const r = renglon(x.id)
          return { arriba: r?.offsetTop ?? 0, alto: r?.offsetHeight ?? 0 }
        })
        desde.current = clientY
        setArrastre({ id: c.id, de: i, a: i, dy: 0, renglones })
      })
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      if (arrastre?.id !== c.id) return
      const { renglones, de } = arrastre
      const [primero, ultimo, suyo] = [renglones[0]!, renglones.at(-1)!, renglones[de]!]
      // No se sale de la lista.
      const dy = Math.max(primero.arriba - suyo.arriba, Math.min(ultimo.arriba + ultimo.alto - suyo.arriba - suyo.alto, e.clientY - desde.current))
      const a = lugarDe(renglones, de, dy)
      if (a !== arrastre.a) momento('paso')
      setArrastre({ ...arrastre, a, dy })
    },
    onPointerUp: () => suelta(true),
    onPointerCancel: () => suelta(false),
    // (Al tomarlo lo pierde el ícono, que traía el dedo: ése no cuenta.)
    onLostPointerCapture: (e: PointerEvent<HTMLButtonElement>) => e.target === e.currentTarget && suelta(false),
    onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
      const hacia = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
      if (!hacia) return
      e.preventDefault()
      alMover(c, i + hacia)
    },
  })
  /** Dónde se ve cada renglón mientras se lleva uno. */
  const lugar = (id: string, i: number): { 'data-arrastra'?: ''; style?: CSSProperties } => {
    if (!arrastre) return {}
    if (arrastre.id === id) return { 'data-arrastra': '', style: { transform: `translateY(${arrastre.dy}px)` } }
    const { de, a, renglones } = arrastre
    const alto = renglones[de]!.alto
    const hacia = i > de && i <= a ? -alto : i < de && i >= a ? alto : 0
    return { style: { transform: `translateY(${hacia}px)` } }
  }
  return { asa, lugar, ordenando: llevando }
}
export const useOrden = useOrdenDe<CajaViva>
