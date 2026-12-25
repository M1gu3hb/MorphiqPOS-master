import { momento } from '~/momentos'
import { JALAR } from '~/tokens'

// MANTENER PARA ORDENAR: las asas de una lista (los puntitos) van en su orilla, justo por donde baja el pulgar. Con el dedo hay
// que dejarlo quieto un momento para tomar el renglón; si se mueve antes, iba de paso y se desplaza la página. Con mouse o
// lápiz se toma al presionar. El asa lleva `touch-action: pan-y` en su CSS.

type Baja = { pointerId: number; pointerType: string; clientX: number; clientY: number }

/** Llama a `toma` cuando de verdad se toma el asa, ya con el dedo capturado. */
export function alMantener(boton: HTMLElement, { pointerId, pointerType, clientX, clientY }: Baja, toma: () => void) {
  const captura = () => {
    boton.setPointerCapture(pointerId)
    toma()
  }
  if (pointerType !== 'touch') return captura()

  const fin = new AbortController()
  const { signal } = fin
  let tomada = false
  const reloj = setTimeout(() => {
    tomada = true
    momento('toque')
    captura()
  }, JALAR.mantiene)
  const olvida = () => {
    clearTimeout(reloj)
    fin.abort()
  }
  const deEste = (f: (e: PointerEvent) => void) => (e: PointerEvent) => e.pointerId === pointerId && f(e)
  addEventListener('pointermove', deEste((e) => !tomada && Math.hypot(e.clientX - clientX, e.clientY - clientY) > JALAR.holgura && olvida()), { signal })
  addEventListener('pointerup', deEste(olvida), { signal })
  addEventListener('pointercancel', deEste(olvida), { signal })
  // Ya tomada, el navegador no desplaza ni abre su menú.
  boton.addEventListener('touchmove', (e) => tomada && e.cancelable && e.preventDefault(), { signal, passive: false })
  boton.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
}
