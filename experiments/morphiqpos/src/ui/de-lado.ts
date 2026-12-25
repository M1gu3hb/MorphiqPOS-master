import { useRef, type PointerEvent } from 'react'

import { JALAR } from '~/tokens'

// ARRASTRAR DE LADO SIN ESTORBAR: sobre un control que se mueve de lado, el dedo puede venir a moverlo o ir de paso, bajando
// la página. Con mouse o lápiz se toma al presionar, como siempre. Con el dedo se espera a saber: si va claramente de lado, el
// control lo toma; si va hacia arriba o hacia abajo, es de la página y el valor no cambia; si no se movió, fue un toque.
// El control lleva `touch-action: pan-y` en su CSS.

type Pasos<T extends HTMLElement> = {
  /** El control toma el dedo. `yaVa`: viene arrastrando; si no, acaba de presionar (o fue un toque). */
  toma: (e: PointerEvent<T>, yaVa: boolean) => void
  mueve: (e: PointerEvent<T>) => void
  suelta: (e: PointerEvent<T>) => void
}

export function useDeLado<T extends HTMLElement = HTMLDivElement>({ toma, mueve, suelta }: Pasos<T>) {
  const dedo = useRef<{ id: number; x: number; y: number; mano: boolean } | null>(null)
  const acaba = (e: PointerEvent<T>) => {
    const d = dedo.current
    if (!d || e.pointerId !== d.id) return
    dedo.current = null
    if (d.mano) return suelta(e)
    if (e.type !== 'pointerup') return
    toma(e, false)
    suelta(e)
  }
  return {
    onPointerDown(e: PointerEvent<T>) {
      if (e.button !== 0 || dedo.current) return
      const mano = e.pointerType !== 'touch'
      dedo.current = { id: e.pointerId, x: e.clientX, y: e.clientY, mano }
      if (!mano) return
      e.currentTarget.setPointerCapture(e.pointerId)
      toma(e, false)
    },
    onPointerMove(e: PointerEvent<T>) {
      const d = dedo.current
      if (!d || e.pointerId !== d.id) return
      if (d.mano) return mueve(e)
      const [dx, dy] = [Math.abs(e.clientX - d.x), Math.abs(e.clientY - d.y)]
      if (dy > dx && dy > JALAR.holgura) dedo.current = null
      if (dx < JALAR.holgura || dy >= dx) return
      d.mano = true
      e.currentTarget.setPointerCapture(e.pointerId)
      toma(e, true)
    },
    onPointerUp: acaba,
    onPointerCancel: acaba,
    // (Al tomarlo, lo pierde el hijo que traía el dedo, y ese aviso también llega aquí.)
    onLostPointerCapture: (e: PointerEvent<T>) => e.target === e.currentTarget && acaba(e),
  }
}
