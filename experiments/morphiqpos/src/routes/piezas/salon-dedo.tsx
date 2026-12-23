import type { PointerEvent } from 'react'

// SEGUIR EL DEDO (o el mouse, o el lápiz) desde que presiona hasta que suelta. Un toque no es arrastre: hay que pasar un
// umbral, y entonces ya no cuenta como toque. Esc, una llamada, girar la pantalla o salir de la ventana lo cancelan.

const UMBRAL: Record<string, number> = { mouse: 4, pen: 6, touch: 8 }
/** Cerca de la orilla de la ventana (px) la página se corre sola, hasta tanto por cuadro. */
const ORILLA = 56
export const CORRE = 12
/** El navegador manda el clic justo después de soltar. */
const CLIC = 60

export type Punto = { x: number; y: number }
export type Pasos = {
  /** Si con eso ya empieza. Mientras no, el movimiento es de quien estaba debajo. */
  empiezaEn?: (p: Punto) => boolean
  empieza?: () => void
  mueve: (p: Punto) => void
  suelta: (p: Punto) => void
  cancela: () => void
  /** Hasta qué altura se ve el plano: en el teléfono, hasta la charola. */
  abajo: () => number
  /** Lo que se corre de lado, si no cabe a lo ancho: el plano o las pestañas, según dónde ande el dedo. */
  riel: (p: Punto) => Riel
}
/** Entre qué orillas (px) y qué tan rápido (px por cuadro). */
export type Riel = { el: HTMLElement | null; de: number; a: number; corre: number }

/** El que va ahora: sólo uno a la vez. */
let vigente: (() => void) | undefined
export const hayGesto = () => vigente !== undefined
export const cancelarGesto = () => vigente?.()

/** Lo que se arrastró no fue un toque: su clic no llega a nadie, ni suena. */
function callarClic(pointerId: number) {
  const callar = (e: MouseEvent) => {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  const oyentes = new AbortController()
  const { signal } = oyentes
  const soltado = (e: globalThis.PointerEvent) => {
    if (e.pointerId === pointerId && e.isTrusted) window.setTimeout(() => oyentes.abort(), CLIC)
  }
  addEventListener('click', callar, { signal, capture: true })
  addEventListener('pointerup', soltado, { signal, capture: true })
  addEventListener('pointercancel', soltado, { signal, capture: true })
  // Si nunca se supo que soltó (se giró la pantalla), el toque que sigue ya cuenta.
  addEventListener('pointerdown', () => oyentes.abort(), { signal, capture: true })
}

/** El toque que saca de un nombre que no se pudo guardar sólo enseña por qué: no hace nada más. */
let callado = false
export const toqueCallado = () => callado
export function callarToque() {
  callado = true
  const oyentes = new AbortController()
  const { signal } = oyentes
  const acabar = () => {
    callado = false
    oyentes.abort()
  }
  const callar = (e: MouseEvent) => {
    e.preventDefault()
    e.stopImmediatePropagation()
    acabar()
  }
  addEventListener('click', callar, { signal, capture: true })
  addEventListener('pointerdown', acabar, { signal, capture: true })
  addEventListener('keydown', acabar, { signal, capture: true })
}
/** Lo que se estaba escribiendo se guarda antes de arrastrar otra cosa. Contesta si se pudo. */
export function dejarElCampo() {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
  return !callado
}

export function seguirDedo(e: PointerEvent<HTMLElement>, pasos: Pasos) {
  if (!e.isPrimary || e.button !== 0 || vigente) return
  const { pointerId, pointerType, clientX: x0, clientY: y0, currentTarget: base } = e
  const ancho = innerWidth
  const oyentes = new AbortController()
  const { signal } = oyentes
  let ultimo: Punto = { x: x0, y: y0 }
  let cuadro = 0
  let va = false
  // Quien empieza pegado a la orilla no la corre hasta que se aleja de ella o va hacia allá.
  const libre = { x: false, y: false }

  const acabar = () => {
    oyentes.abort()
    cancelAnimationFrame(cuadro)
    vigente = undefined
  }
  const cancelar = () => {
    acabar()
    if (va) pasos.cancela()
  }
  /** Con el dedo en la orilla se corre la página o, de lado, el plano que no cabe. Contesta si todavía hay a dónde. */
  const correr = () => {
    const pasa = (eje: 'x' | 'y', v: number, v0: number, fin: number, ini = 0) => {
      const p = (v < ini + ORILLA ? v - ini - ORILLA : v > fin - ORILLA && v < fin ? v - (fin - ORILLA) : 0) / ORILLA
      libre[eje] ||= p === 0 && v < fin
      return libre[eje] || (v - v0) * p > 0 ? p : 0
    }
    const { el: riel, de, a, corre } = pasos.riel(ultimo)
    const antes = [scrollY, riel?.scrollLeft]
    scrollBy({ top: pasa('y', ultimo.y, y0, pasos.abajo()) * CORRE, behavior: 'instant' })
    riel?.scrollBy({ left: pasa('x', ultimo.x, x0, a, de) * corre, behavior: 'instant' })
    return scrollY !== antes[0] || riel?.scrollLeft !== antes[1]
  }
  const dibujar = () => {
    cuadro = 0
    const sigue = correr()
    pasos.mueve(ultimo)
    if (sigue) cuadro = requestAnimationFrame(dibujar)
  }
  const mover = (ev: globalThis.PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    // El botón se soltó donde la ventana ya no lo vio.
    if (pointerType === 'mouse' && ev.buttons === 0) return cancelar()
    ultimo = { x: ev.clientX, y: ev.clientY }
    if (!va) {
      if (Math.hypot(ultimo.x - x0, ultimo.y - y0) < (UMBRAL[pointerType] ?? UMBRAL.touch)) return
      if (pasos.empiezaEn && !pasos.empiezaEn(ultimo)) return
      va = true
      callarClic(pointerId)
      if (base.isConnected) base.setPointerCapture(pointerId)
      pasos.empieza?.()
    }
    cuadro ||= requestAnimationFrame(dibujar)
  }
  const soltar = (ev: globalThis.PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    acabar()
    if (va) pasos.suelta({ x: ev.clientX, y: ev.clientY })
  }
  const tecla = (ev: KeyboardEvent) => {
    if (!va) return
    ev.preventDefault()
    ev.stopImmediatePropagation()
    if (ev.key === 'Escape') cancelar()
  }

  vigente = cancelar
  addEventListener('pointermove', mover, { signal })
  addEventListener('pointerup', soltar, { signal })
  // El que manda `alLlevarPestana` a las pestañas de vidrio no es de verdad: aquí no cancela.
  addEventListener('pointercancel', (ev) => ev.isTrusted && ev.pointerId === pointerId && cancelar(), { signal })
  addEventListener('keydown', tecla, { signal, capture: true })
  addEventListener('blur', cancelar, { signal })
  // La barra del navegador también cambia el alto: sólo cuenta si cambió el ancho.
  addEventListener('resize', () => innerWidth !== ancho && cancelar(), { signal })
  document.addEventListener('visibilitychange', cancelar, { signal })
  // Dejar el dedo quieto no abre el menú del navegador.
  if (pointerType !== 'mouse') addEventListener('contextmenu', (ev) => ev.preventDefault(), { signal })
}
