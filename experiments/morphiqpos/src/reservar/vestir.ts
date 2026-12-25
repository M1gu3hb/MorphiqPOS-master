import { armado } from '~/portal/disenos'
import { LETRAS, type DisenoId, type Guardado, type LetraId } from '~/portal/estilos'
import type { Tema } from '~/portal/colores'

// CÓMO SE VE. La cara es la del portal del comensal (portal/estilos.ts): mismos diseños, colores, letras y formas, y la misma
// protección para que siempre se lea. Aquí sólo cambia cómo se arma la página con cada uno.

export type Traza = Readonly<{
  /** Cómo se dice cuántos: la mesa puesta, o el número en grande. */
  personas: 'mesa' | 'numero'
  dia: 'semanas' | 'lista'
  hora: 'ruleta' | 'impresa' | 'lista'
}>
const TRAZAS: Readonly<Record<DisenoId, Traza>> = {
  color: { personas: 'mesa', dia: 'semanas', hora: 'ruleta' },
  impresa: { personas: 'mesa', dia: 'semanas', hora: 'impresa' },
  grande: { personas: 'numero', dia: 'lista', hora: 'lista' },
  barra: { personas: 'mesa', dia: 'semanas', hora: 'impresa' },
}
export function vestir(cara: Guardado, delTelefono: Tema) {
  const a = armado(cara, delTelefono)
  return { ...a, traza: TRAZAS[a.estilo.diseno] }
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
