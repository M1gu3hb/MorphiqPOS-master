import { useSyncExternalStore } from 'react'

// El tema de la página (<html data-theme>), puesto antes de pintar por /liquid/assets/head.js.
// Cambiarlo desde el interruptor de la cabecera es un giro de página entero: el `turnTheme` del sitio de
// Liquid Glass UI, que es la demo «Toggle the theme» de glimm (glimm.dev, MIT) tocada por `sweepPage`
// con sus números y sus dos paletas. Copiado tal cual de src/site/theme.ts del repositorio original.

export type Theme = 'light' | 'dark'
export const THEME_KEY = 'morphiq-liquid-theme'
const BAR = { light: '#f6f7fb', dark: '#03050b' }

const listeners = new Set<() => void>()
const read = (): Theme => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark')

export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    read,
    () => 'dark' as Theme,
  )
  return [theme, setTheme]
}

const TURN = {
  look: 'band' as const,
  gather: 620,
  hold: 1,
  strike: 1,
  snap: 440,
  release: 220,
  run: 2700,
  tight: 28,
  curve: 0.12,
  alpha: 1.1,
  brightness: 1.15,
  dim: 1.15,
  swell: 0.15,
  tones: 0,
  soft: 1.2,
  dusk: 0.09,
}
const PALETTE = {
  dark: { a: [0.6845, 0.4668, 0.5485], b: [0.3523, 0.3275, 0.4449], c: [0.5, 0.5, 0.5], d: [0.8777, 0.2144, 0.525] },
  light: { a: [0.2145, 0.5587, 0.8347], b: [0.258, 0.2285, 0.173], c: [0.5, 0.5, 0.5], d: [0.3511, 0.9302, 0.6401] },
}

const sweep = () => import('../components/liquid-glass/glass-sweep')
export const warmTheme = () => void sweep().catch(() => {})

/** Gira el tema desde el control presionado. Sin giro posible (movimiento reducido, sin WebGL…) cambia al momento. */
export function turnTheme(t: Theme, control: Element) {
  sweep().then(
    ({ sweepFrom, sweepPage }) => {
      const { at, keep, above } = sweepFrom(control, 'center')
      const played = sweepPage({ at, keep, above, from: 'top', colors: null, tune: { ...TURN, palette: PALETTE[t] }, work: Promise.resolve(), change: () => setTheme(t) })
      if (!played) setTheme(t)
    },
    () => setTheme(t),
  )
}

export function setTheme(t: Theme) {
  document.documentElement.setAttribute('data-theme', t)
  document.documentElement.style.colorScheme = t
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', BAR[t])
  try {
    localStorage.setItem(THEME_KEY, t)
  } catch {}
  listeners.forEach((l) => l())
  // Los colores cambian de golpe: las transiciones que dispara el cambio se terminan antes de pintar.
  const swap = new ResizeObserver(() => {
    swap.disconnect()
    for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish()
  })
  swap.observe(document.documentElement)
}
