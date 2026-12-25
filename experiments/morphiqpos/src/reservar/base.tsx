import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

// Lo que comparten las piezas de la página. Lo demás es del portal del comensal (portal/base.tsx).
export { Boton, cx, flechas, Ico, vars } from '~/portal/base'

/** Sin movimiento: lo pidió el teléfono, o la página va en calma. */
export const enCalma = () => document.documentElement.dataset.movimiento === 'calma' || matchMedia('(prefers-reduced-motion: reduce)').matches

/** Lo de antes se va mientras lo nuevo entra, en el mismo lugar. `alMedir`: lo que mide lo nuevo, para que la hoja lo siga. */
export function Cambia({ clave, sentido, alMedir, children }: { clave: string; sentido: 1 | -1; alMedir: (alto: number) => void; children: ReactNode }) {
  const antes = useRef({ clave, nodo: children })
  const [sale, ponSale] = useState<{ clave: string; nodo: ReactNode } | null>(null)
  const caja = useRef<HTMLDivElement>(null)
  if (antes.current.clave !== clave && sale?.clave !== antes.current.clave) ponSale(antes.current)
  useEffect(() => {
    antes.current = { clave, nodo: children }
  })
  useEffect(() => {
    if (!sale) return
    const t = setTimeout(() => ponSale(null), enCalma() ? 0 : 260)
    return () => clearTimeout(t)
  }, [sale])
  useLayoutEffect(() => {
    const e = caja.current
    if (!e) return
    const mide = () => alMedir(e.offsetHeight)
    mide()
    const o = new ResizeObserver(mide)
    o.observe(e)
    return () => o.disconnect()
  }, [clave])
  return (
    <>
      {sale && sale.clave !== clave && (
        <div key={sale.clave} className="r-panel" data-sale="" data-sentido={sentido} inert aria-hidden>
          <div>{sale.nodo}</div>
        </div>
      )}
      <div key={clave} className="r-panel" data-sentido={sentido}>
        <div ref={caja}>{children}</div>
      </div>
    </>
  )
}
