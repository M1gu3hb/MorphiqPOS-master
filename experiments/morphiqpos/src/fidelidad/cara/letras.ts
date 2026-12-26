import { LETRAS as DEL_PORTAL, type LetraId } from '~/portal/estilos'

// LAS LETRAS DE LA TARJETA: las cinco del portal y cuatro más, que ya vienen con el sitio.

type Letra = Omit<(typeof DEL_PORTAL)[LetraId], 'texto'> & { /** Lo que ocupa una letra contra su tamaño. */ ancho: number }
export type LetraDeCara = LetraId | 'maciza' | 'alta' | 'maquina' | 'moderna'
const DE = '/fonts/'
export const LETRAS: Record<LetraDeCara, Letra> = {
  limpia: { ...DEL_PORTAL.limpia, ancho: 0.55 },
  clasica: { ...DEL_PORTAL.clasica, ancho: 0.47 },
  revista: { ...DEL_PORTAL.revista, ancho: 0.56 },
  rotulo: { ...DEL_PORTAL.rotulo, ancho: 0.42 },
  cercana: { ...DEL_PORTAL.cercana, ancho: 0.55 },
  maciza: { nombre: 'Maciza', ancho: 0.66, titulo: { familia: "'Archivo Black', 'Arial Black', sans-serif", peso: 400, aire: '-0.035em', renglon: 0.94, escala: 0.86 }, archivos: [{ familia: 'Archivo Black', src: `${DE}archivo-black.woff2`, peso: 400 }] },
  alta: { nombre: 'Alta', ancho: 0.41, titulo: { familia: "'Bebas Neue', 'Arial Narrow', sans-serif", peso: 400, aire: '0.01em', renglon: 0.9, escala: 1.2, mayusculas: true }, archivos: [{ familia: 'Bebas Neue', src: `${DE}bebas-neue.woff2`, peso: 400 }] },
  maquina: { nombre: 'De máquina', ancho: 0.6, titulo: { familia: "'Geist Mono', ui-monospace, monospace", peso: 500, aire: '-0.04em', renglon: 1.02, escala: 0.9 }, archivos: [{ familia: 'Geist Mono', src: `${DE}geist-mono.woff2`, peso: 500 }] },
  moderna: { nombre: 'Moderna', ancho: 0.78, titulo: { familia: "'Michroma', ui-sans-serif, sans-serif", peso: 400, aire: '-0.02em', renglon: 1.08, escala: 0.72 }, archivos: [{ familia: 'Michroma', src: `${DE}michroma.woff2`, peso: 400 }] },
}
const pedidas = new Set<string>()
/** Baja la letra una sola vez. Si no llega, se ve la del teléfono. */
export function traeLetra(id: LetraDeCara) {
  if (typeof document === 'undefined' || !document.fonts) return
  for (const a of LETRAS[id].archivos) {
    if (pedidas.has(a.src)) continue
    pedidas.add(a.src)
    const f = new FontFace(a.familia, `url(${a.src}) format("woff2")`, { weight: String(a.peso), display: 'swap' })
    f.load().then((x) => document.fonts.add(x), () => pedidas.delete(a.src))
  }
}
