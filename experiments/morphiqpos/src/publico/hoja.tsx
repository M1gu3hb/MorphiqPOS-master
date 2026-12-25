import { useEffect, type ReactNode, type RefObject } from 'react'

// LA HOJA QUE SUBE DESDE ABAJO, y que se baja con el dedo. Se arrastra desde donde sea; si lo de adentro se está recorriendo, primero
// se recorre. Teclado: Escape. Con ratón: su agarradera, o tocar afuera.

const SE_VA = 110
/** Pixeles por milisegundo: un tirón corto también la baja. */
const TIRON = 0.55

function seArrastra(d: HTMLDialogElement) {
  let toma: { y: number; t: number; va: number; movio: boolean } | null = null
  const empieza = (y: number) => (toma = { y, t: performance.now(), va: 0, movio: false })
  const mueve = (y: number): boolean => {
    if (!toma) return false
    const va = y - toma.y
    if (!toma.movio && (va < 6 || d.scrollTop > 0)) {
      // Todavía se está recorriendo lo de adentro: se cuenta desde aquí.
      if (d.scrollTop > 0) empieza(y)
      return false
    }
    toma.movio = true
    toma.va = Math.max(0, va)
    d.style.transition = 'none'
    d.style.transform = `translateY(${toma.va}px)`
    return true
  }
  const suelta = () => {
    if (!toma) return
    const { movio, va, t } = toma
    toma = null
    if (!movio) return
    d.style.transition = ''
    const cierra = va > SE_VA || va / Math.max(1, performance.now() - t) > TIRON
    if (cierra) d.close()
    requestAnimationFrame(() => (d.style.transform = ''))
  }
  const toca = (e: TouchEvent) => e.touches.length === 1 && void empieza(e.touches[0].clientY)
  const recorre = (e: TouchEvent) => mueve(e.touches[0].clientY) && e.cancelable && e.preventDefault()
  const raton = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || !(e.target as Element).closest('.pu-asa')) return
    empieza(e.clientY)
    const va = (x: PointerEvent) => void mueve(x.clientY)
    const fin = () => {
      suelta()
      removeEventListener('pointermove', va)
      removeEventListener('pointerup', fin)
    }
    addEventListener('pointermove', va)
    addEventListener('pointerup', fin)
  }
  d.addEventListener('touchstart', toca, { passive: true })
  d.addEventListener('touchmove', recorre, { passive: false })
  d.addEventListener('touchend', suelta)
  d.addEventListener('touchcancel', suelta)
  d.addEventListener('pointerdown', raton)
  return () => {
    d.removeEventListener('touchstart', toca)
    d.removeEventListener('touchmove', recorre)
    d.removeEventListener('touchend', suelta)
    d.removeEventListener('touchcancel', suelta)
    d.removeEventListener('pointerdown', raton)
  }
}

export function Hoja({ hoja, titulo, className = '', children }: { hoja: RefObject<HTMLDialogElement | null>; /** `id` de su título. */ titulo: string; className?: string; children: ReactNode }) {
  useEffect(() => {
    const d = hoja.current
    if (!d) return
    const deja = seArrastra(d)
    return () => {
      deja()
      d.close()
    }
  }, [hoja])
  return (
    <dialog ref={hoja} className={`pu pu-hoja ${className}`} aria-labelledby={titulo} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div className="pu-hoja-dentro">
        <i aria-hidden className="pu-asa" />
        {children}
      </div>
    </dialog>
  )
}
