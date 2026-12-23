import { useEffect, useRef, type PointerEvent } from 'react'

import type { Resorte } from '~/tokens'

// Lo que hace que algo se sienta con peso al soltarlo: con qué velocidad iba el dedo, cómo se frena y cómo se acomoda.

/** Lo que cuenta para la velocidad del dedo: sus últimos milisegundos. Si se quedó quieto antes de soltar, no hay vuelo. */
const MEMORIA = 90

/** Por dónde ha ido el dedo, para saber a qué velocidad iba al soltar (unidades por segundo). */
export class Rastro {
  private puntos: { t: number; x: number }[] = []
  empieza(t: number, x: number) {
    this.puntos = [{ t, x }]
  }
  pon(t: number, x: number) {
    this.puntos = [...this.puntos.filter((p) => t - p.t <= MEMORIA), { t, x }]
  }
  /** Con menos recorrido que `minimo` (ms) no se sabe todavía: dos avisos del dedo muy juntos parecen prisa y no lo son. */
  velocidad(t: number, minimo = 8) {
    const viven = this.puntos.filter((p) => t - p.t <= MEMORIA)
    if (viven.length < 2) return 0
    const [a, z] = [viven[0], viven[viven.length - 1]]
    return z.t - a.t < minimo ? 0 : ((z.x - a.x) / (z.t - a.t)) * 1000
  }
}

/** Dónde queda y a qué velocidad va, un cuadro después, algo que un resorte lleva a su lugar. */
export function alResorte(x: number, v: number, meta: number, r: Resorte, dt: number): [x: number, v: number] {
  const pasos = Math.max(1, Math.ceil(dt / 0.008))
  const h = dt / pasos
  for (let i = 0; i < pasos; i++) {
    v += (((meta - x) * r.rigidez - v * r.amortiguacion) / r.masa) * h
    x += v * h
  }
  return [x, v]
}

/** Un solo reloj de cuadros por pieza: corre `cuadro` hasta que diga que ya no se mueve nada. */
export function useCuadros() {
  const pide = useRef(0)
  const para = () => {
    cancelAnimationFrame(pide.current)
    pide.current = 0
  }
  const corre = (cuadro: (dt: number) => boolean) => {
    para()
    let antes = performance.now()
    const uno = (t: number) => {
      const dt = Math.min(0.05, Math.max(0, (t - antes) / 1000))
      antes = t
      if (cuadro(dt)) pide.current = requestAnimationFrame(uno)
      else pide.current = 0
    }
    pide.current = requestAnimationFrame(uno)
  }
  useEffect(() => para, [])
  return { corre, para }
}

/**
 * La rueda del mouse sobre una pieza que gira. Sólo manda si el mouse se movió ya encima de ella: si la pieza le pasó por
 * debajo mientras se desplazaba la hoja, la hoja se sigue desplazando. `alRodar` recibe muescas (con decimales en un trackpad).
 */
export function useRodar<T extends HTMLElement>(alRodar: (muescas: number) => void) {
  const ref = useRef<T>(null)
  const lista = useRef(false)
  const hacer = useRef(alRodar)
  hacer.current = alRodar
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const rueda = (e: WheelEvent) => {
      if (!lista.current || e.ctrlKey) return
      e.preventDefault()
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      hacer.current(e.deltaMode === 1 ? d / 3 : d / 100)
    }
    // (React la oye pasiva y así no se puede detener el desplazamiento.)
    el.addEventListener('wheel', rueda, { passive: false })
    return () => el.removeEventListener('wheel', rueda)
  }, [])
  const encima = {
    onPointerMoveCapture: (e: PointerEvent) => {
      if (e.movementX || e.movementY) lista.current = true
    },
    onPointerLeave: () => {
      lista.current = false
    },
  }
  return { ref, encima }
}
