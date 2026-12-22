import { momento } from '~/momentos'
import type { Tema } from '~/tokens'

import { prefs, seMueve, setTema } from './prefs'

// El giro de página del cambio de tema: el mismo de /liquid (experimento 002), que es la demo «Toggle the
// theme» de glimm (glimm.dev, MIT) tocada por `sweepPage` del kit. Aquí sólo cambia lo que se cambia:
// el tema real es el `setTema` del POS (su clave, sus colores de barra), no el `setTheme` de Liquid.

// Copiados de experiments/liquid/src/site/theme.ts (`TURN` y `PALETTE`).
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

// Diferido, como en Liquid: el kit del giro no pesa hasta que se acerca la mano al botón.
const barrido = () => import('@/components/liquid-glass/glass-sweep')

let calentado: Element | null = null
let sinCalentar = () => {}

/** Precarga el giro (al acercarse o enfocar el botón): el módulo y, cuando el navegador está libre, sus programas de GL y la primera foto de la página. */
export const calentarTema = (control?: Element) => {
  if (!seMueve()) return
  barrido().then(
    ({ warmSweep }) => {
      if (!control || calentado === control) return
      calentado = control
      sinCalentar()
      sinCalentar = warmSweep(control, 'center')
    },
    () => {},
  )
}

/**
 * El fondo del POS es `position: fixed`, y el kit pinta lo fijo AL FINAL de la foto de la página (así se ve lo
 * que va pegado a la ventana): la malla opaca quedaba encima de todas las tarjetas y el giro inclinaba una foto sin
 * contenido. Mientras dura el giro el fondo pasa a `absolute`, puesto en el scroll actual y del alto de la ventana
 * (ocupa justo lo mismo y no se mueve), con lo que entra en la foto en su sitio, debajo de todo.
 */
function fondoEnLaFoto() {
  const fondo = document.querySelector<HTMLElement>('.a-fondo')
  if (!fondo) return () => {}
  const e = fondo.style
  // Para el giro sí entra el fondo de verdad (el lienzo), no la malla CSS de <body>.
  fondo.removeAttribute('data-glass-skip')
  e.position = 'absolute'
  e.top = `${scrollY}px`
  e.height = `${innerHeight}px`
  e.bottom = 'auto'
  const volver = () => {
    obs.disconnect()
    window.clearTimeout(tope)
    for (const p of ['position', 'top', 'height', 'bottom']) e.removeProperty(p)
    fondo.setAttribute('data-glass-skip', '')
  }
  // Termina cuando el giro termina: `data-sweep` aparece al cambiar de página y se va al acabar.
  let visto = false
  const obs = new MutationObserver(() => {
    const hay = document.documentElement.hasAttribute('data-sweep')
    if (hay) visto = true
    else if (visto) volver()
  })
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-sweep'] })
  const tope = window.setTimeout(volver, 9000)
  return volver
}

/** Gira el tema desde el control presionado. En «calma», en la versión ligera, con movimiento reducido o sin giro posible, cambia al momento. */
export function girarTema(t: Tema, control: Element) {
  momento(t === 'dark' ? 'oscuro' : 'claro', { desde: control })
  const reducido = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reducido || !seMueve() || prefs().version === 'ligera') return setTema(t)
  barrido().then(
    ({ sweepFrom, sweepPage }) => {
      const volver = fondoEnLaFoto()
      const { at, keep, above } = sweepFrom(control, 'center')
      // El doblez llega justo a todos los bordes de la ventana (el campo del kit acaba a `GATHER.reach`
      // = 1.15 veces el alcance): con el alcance de serie, el lado más corto de la pantalla, su borde
      // cortaba las tarjetas del POS y dejaba una costura en medio de una cifra.
      const span = Math.ceil(Math.max(at.x, innerWidth - at.x, at.y, innerHeight - at.y) / 1.15) + 1
      const jugado = sweepPage({ at, keep, above, span, from: 'top', colors: null, tune: { ...TURN, palette: PALETTE[t] }, work: Promise.resolve(), change: () => setTema(t) })
      if (!jugado) {
        volver()
        setTema(t)
      }
    },
    () => setTema(t),
  )
}
