import { useEffect, useRef, useState, type ReactNode } from 'react'

import { seMueve } from '~/site/prefs'

/** Dos cosas que se turnan el mismo lugar: lo de antes se va ahí mismo mientras llega lo que sigue. Con la misma `clave` no hay relevo. Lo que se va no entra en el reflejo del vidrio que llega. */
export function Relevo({ clave, children }: { clave: string; children: ReactNode }) {
  const ultimo = useRef(children)
  const [va, setVa] = useState<{ clave: string; antes?: { clave: string; que: ReactNode } }>({ clave })
  if (va.clave !== clave) setVa({ clave, antes: seMueve() ? { clave: va.clave, que: ultimo.current } : undefined })
  useEffect(() => {
    ultimo.current = children
  })
  return (
    <div className="ve-relevo">
      <div key={clave}>{children}</div>
      {va.antes && va.antes.clave !== clave && (
        <div key={va.antes.clave} aria-hidden inert data-glass-skip="" data-se-va onAnimationEnd={(e) => e.target === e.currentTarget && setVa({ clave })}>
          {va.antes.que}
        </div>
      )}
    </div>
  )
}
