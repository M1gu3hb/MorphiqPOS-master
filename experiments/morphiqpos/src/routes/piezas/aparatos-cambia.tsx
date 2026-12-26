import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { cx } from '~/ui/base'

type Capa = Readonly<{ clave: string; hijos: ReactNode }>
/** Lo que tarda en irse lo de antes (partes/aparatos.css, `at-cambia-sale`). */
const SE_VA = 220

/**
 * Lo que cambia de contenido sin cortes: lo de antes se va mientras llega lo nuevo, los dos en el mismo lugar. `clave` dice
 * cuándo es otra cosa; con la misma, lo de adentro se actualiza sin moverse.
 */
export function Cambia({ clave, className, children }: { clave: string; className?: string; children: ReactNode }) {
  const antes = useRef<Capa>({ clave, hijos: children })
  const [sale, setSale] = useState<Capa | null>(null)
  const movio = useRef(false)
  useLayoutEffect(() => {
    if (antes.current.clave !== clave) {
      movio.current = true
      setSale(antes.current)
    }
    antes.current = { clave, hijos: children }
  })
  useEffect(() => {
    if (!sale) return
    const t = window.setTimeout(() => setSale(null), SE_VA)
    return () => window.clearTimeout(t)
  }, [sale])
  return (
    <span className={cx('at-cambia', className)} data-movio={movio.current ? '' : undefined}>
      {sale && sale.clave !== clave && (
        <span key={sale.clave} className="at-cambia-sale" aria-hidden inert>
          {sale.hijos}
        </span>
      )}
      <span key={clave}>{children}</span>
    </span>
  )
}
