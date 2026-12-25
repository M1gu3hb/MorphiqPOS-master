import { Children, isValidElement, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react'

import { useEstirar } from './estirar'

/**
 * Una lista, o un bloque que se abre, que hace su lugar y lo devuelve: nada aparece ni se va de golpe. Es `useEstirar` sin
 * tener que marcar los renglones. Cada hijo lleva su `key` y dibuja un solo elemento.
 */
export function Continuo({ como: Caja = 'div', className, children }: { como?: 'div' | 'ul'; className?: string; children: ReactNode }) {
  const caja = useRef<HTMLElement>(null)
  const claves = Children.toArray(children).filter(isValidElement).map((hijo) => String(hijo.key))
  // Antes de que se acomoden: cada renglón lleva su clave. Los que se están yendo ya no cuentan.
  useLayoutEffect(() => {
    const suyos = Array.from(caja.current?.children ?? []).filter((x): x is HTMLElement => x instanceof HTMLElement && x.dataset.fantasma === undefined)
    suyos.forEach((x, n) => (x.dataset.e = claves[n]))
  })
  const estira = useEstirar(caja, claves.join())
  return (
    <Caja ref={caja as Ref<never>} {...estira} className={className}>
      {children}
    </Caja>
  )
}
