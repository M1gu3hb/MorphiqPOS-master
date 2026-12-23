import { memo, type RefObject } from 'react'

import { PALETAS, type PaletaId } from '~/tokens'

import { vars } from './base'
import type { Seccion } from './de-carta'

// El fondo: una malla por sección que sube con sus platillos, y una para cada vista. Son degradados quietos; lo único que se
// mueve es dónde están.

const VISTAS = { mesa: 'cielo', cuenta: 'brasa', valorar: 'lima' } as const satisfies Record<string, PaletaId>
/** Cuánto asoma la siguiente antes de llegar: lo que mide su difuminado. */
const ASOMA = 170

const malla = (id: PaletaId, tema: 'light' | 'dark') => {
  const [c0, c1, c2, c3, c4] = PALETAS[id][tema].malla
  return [
    `radial-gradient(78% 82% at 0% 0%, ${c0} 0%, ${c0} 18%, transparent 100%)`,
    `radial-gradient(70% 78% at 100% 0%, ${c1} 0%, transparent 100%)`,
    `radial-gradient(76% 76% at 100% 100%, ${c2} 0%, transparent 100%)`,
    `radial-gradient(70% 72% at 0% 100%, ${c3} 0%, transparent 100%)`,
    `radial-gradient(46% 40% at 38% 62%, ${c4} 0%, transparent 100%)`,
    `linear-gradient(${c4}, ${c4})`,
  ].join(', ')
}
const tinte = (id: PaletaId) => vars({ '--claro': malla(id, 'light'), '--oscuro': malla(id, 'dark') })

/** Pone el color de cada sección a la altura en que va la suya. */
export function funde(fondo: HTMLElement | null, alturas: readonly number[]) {
  const alto = fondo?.offsetHeight ?? 0
  fondo?.querySelectorAll<HTMLElement>('[data-capa]').forEach((c, k) => {
    const y = k === 0 ? 0 : Math.max(0, (alturas[k] ?? Infinity) - 24)
    c.style.visibility = y > alto + ASOMA ? 'hidden' : ''
    c.style.transform = `translateY(${Math.min(y, alto + ASOMA)}px)`
  })
}

export const Fondo = memo(function Fondo({ caja, secciones, vista }: { caja: RefObject<HTMLDivElement | null>; secciones: readonly Seccion[]; vista: string }) {
  return (
    <div className="p-fondo" ref={caja} aria-hidden>
      {vista === 'parado' ? (
        <span className="p-capa" data-tinte="" style={tinte('cielo')} />
      ) : (
        <>
          {secciones.map((s) => (
            <span key={s.id} className="p-capa" data-capa="" data-categoria={s.id} />
          ))}
          {(Object.keys(VISTAS) as (keyof typeof VISTAS)[]).map((v) => (
            <span key={v} className="p-capa" data-tinte="" data-ve={vista === v ? '' : undefined} style={tinte(VISTAS[v])} />
          ))}
        </>
      )}
    </div>
  )
})
