import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import type { DeCarta } from './de-carta'

/**
 * En qué sección va una lista que baja (`[data-seccion]`) y cómo ir a otra. `linea`: a qué altura de la caja cuenta como que ya
 * se llegó, de 0 a 1. Avisa a qué altura va cada una, para que el fondo la siga.
 */
export function useSecciones({ secciones, alFundir, linea, depende }: Pick<DeCarta, 'secciones' | 'alFundir'> & { linea: number; depende: readonly unknown[] }) {
  const rollo = useRef<HTMLElement>(null)
  const [aqui, setAqui] = useState(0)
  /** A la que se pidió ir: mientras se llega, no se prenden las de en medio. */
  const destino = useRef<number>(undefined)
  const partes = () => [...(rollo.current?.querySelectorAll<HTMLElement>('[data-seccion]') ?? [])]
  const mide = () => {
    const r = rollo.current
    if (!r) return
    const p = partes()
    const fin = r.scrollTop + r.clientHeight >= r.scrollHeight - 2
    const i = fin && r.scrollTop > 0 ? p.length - 1 : p.reduce((va, s, k) => (s.offsetTop <= r.scrollTop + r.clientHeight * linea ? k : va), 0)
    alFundir(p.map((s) => s.offsetTop - r.scrollTop + r.offsetTop))
    if (destino.current === undefined) setAqui(i)
  }
  useLayoutEffect(mide, [secciones, ...depende])
  useEffect(() => {
    const r = rollo.current
    if (!r) return
    const llego = () => {
      destino.current = undefined
    }
    const m = new ResizeObserver(mide)
    m.observe(r)
    r.addEventListener('scrollend', llego)
    r.addEventListener('pointerdown', llego)
    return () => {
      m.disconnect()
      r.removeEventListener('scrollend', llego)
      r.removeEventListener('pointerdown', llego)
    }
  }, [secciones, ...depende])
  const va = (i: number) => {
    destino.current = i
    setAqui(i)
    rollo.current?.scrollTo({ top: partes()[i]?.offsetTop ?? 0, behavior: 'smooth' })
  }
  return { rollo, aqui, mide, va }
}
