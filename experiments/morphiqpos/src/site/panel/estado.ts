import { useSyncExternalStore } from 'react'

import { momento } from '~/momentos'

// El estado de apertura del panel de personalización. Vive fuera de React para que lo abran el engrane de la
// cabecera y la tarjeta del índice, y para recordar a quién devolverle el foco al cerrar.

let abierto = false
let origen: HTMLElement | null = null
/** La sección a la que se abre (una sola vez: el panel la toma al montarse o al avisarle). */
let seccion: string | null = null
const oyentes = new Set<() => void>()
const pidenSeccion = new Set<() => void>()
const poner = (v: boolean) => {
  if (abierto === v) return
  abierto = v
  momento(v ? 'abrir' : 'cerrar')
  oyentes.forEach((o) => o())
}

/** Abre el panel; con `en`, directo en esa sección (su `id` de SECCIONES). */
export function abrirPanel(en?: string) {
  seccion = en ?? null
  // Ya abierto (en el teléfono y la tableta el engrane sigue a la vista): sólo se va a la sección, y el foco vuelve
  // al cerrar a quien lo abrió la primera vez.
  if (abierto) {
    if (seccion) pidenSeccion.forEach((o) => o())
    return
  }
  const a = document.activeElement
  origen = a instanceof HTMLElement && a !== document.body ? a : null
  poner(true)
}

export function cerrarPanel() {
  poner(false)
  // El foco vuelve a quien lo abrió (el engrane o el botón del índice).
  const destino = origen?.isConnected ? origen : document.getElementById('a-engrane')
  destino?.focus({ preventScroll: true })
  origen = null
}

/** Al salir alguien, el panel se va con el POS: sin su sonido (suena la salida) y sin devolver el foco. */
export function soltarPanel() {
  if (!abierto) return
  abierto = false
  origen = null
  oyentes.forEach((o) => o())
}

export const alternarPanel = () => (abierto ? cerrarPanel() : abrirPanel())

export const panelAbierto = () => abierto

/** La sección pedida al abrir, una vez. */
export function tomarSeccion(): string | null {
  const s = seccion
  seccion = null
  return s
}

/** El panel abierto escucha aquí cuando le piden otra sección. */
export function alPedirSeccion(cb: () => void) {
  pidenSeccion.add(cb)
  return () => {
    pidenSeccion.delete(cb)
  }
}

export function usePanelAbierto() {
  return useSyncExternalStore(
    (cb) => {
      oyentes.add(cb)
      return () => oyentes.delete(cb)
    },
    panelAbierto,
    () => false,
  )
}
