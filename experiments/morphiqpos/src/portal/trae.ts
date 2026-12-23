import type { ComponentType } from 'react'

import { CartaCorrida } from './carta'
import type { DeCarta } from './de-carta'
import { LETRAS, type DisenoId, type LetraId } from './estilos'

// Cada quien baja sólo lo suyo. «A color» viene con la página; los otros traen su código, su hoja y su letra cuando el negocio
// los elige. Si algo no llega, se ve «A color» y con la letra del teléfono: la carta siempre se puede leer.

export type Carta = ComponentType<DeCarta>
const OTROS: Partial<Record<DisenoId, () => Promise<{ default: Carta }>>> = {
  impresa: () => import('./carta-impresa'),
  grande: () => import('./carta-grande'),
  barra: () => import('./carta-barra'),
}
/** Los que ya se pueden usar. */
export const HECHOS: readonly DisenoId[] = ['color', ...(Object.keys(OTROS) as DisenoId[])]

const ya = new Map<DisenoId, Carta>([['color', CartaCorrida]])
export const cartaYa = (d: DisenoId) => ya.get(d) ?? null

const hoja = (d: DisenoId) =>
  new Promise<void>((si, no) => {
    const l = document.createElement('link')
    l.rel = 'stylesheet'
    l.href = `/morphiqpos/css/portal-${d}.css`
    l.onload = () => si()
    l.onerror = () => {
      l.remove()
      no(new Error(`No llegó ${l.href}`))
    }
    document.head.append(l)
  })

/** Deja listo un diseño. `false`: no llegó. */
export async function traeDiseno(d: DisenoId): Promise<boolean> {
  const trae = OTROS[d]
  if (ya.has(d) || !trae) return ya.has(d)
  try {
    const [m] = await Promise.all([trae(), hoja(d)])
    ya.set(d, m.default)
    return true
  } catch {
    return false
  }
}

const pedidas = new Set<string>()
/** Sólo la letra elegida. Mientras llega, el texto ya se lee con la del teléfono. */
export function traeLetra(id: LetraId) {
  for (const a of LETRAS[id].archivos) {
    if (pedidas.has(a.src)) continue
    pedidas.add(a.src)
    const f = new FontFace(a.familia, `url(${a.src}) format("woff2")`, { weight: String(a.peso), display: 'swap' })
    document.fonts.add(f)
    f.load().catch(() => pedidas.delete(a.src))
  }
}
