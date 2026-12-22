import type { ReactNode } from 'react'

import { RENGLONES, type RenglonPapel } from '~/data/papel'

import type { Parte } from './papeles'
import { PapelImpreso } from './ticket'

// El papel donde se decide qué lleva: el mismo de la impresora (`PapelImpreso`), con sus renglones quitables como botones.
// Recibe todas las partes; las que están fuera se cierran en su lugar, así el papel se acorta y se alarga sin saltos.

/** Hasta dónde (px) cuenta un toque que cayó cerca de un renglón: en el papel miden menos que un dedo. */
const CERCA = 14

/** Junta lo que se quita junto (los dos renglones del desglose) y, por otro lado, lo que siempre sale. */
function porClave(partes: readonly Parte[]) {
  const g: { clave?: RenglonPapel; partes: Parte[] }[] = []
  for (const p of partes) {
    const ultimo = g.at(-1)
    if (ultimo && ultimo.clave === p.clave) ultimo.partes.push(p)
    else g.push({ clave: p.clave, partes: [p] })
  }
  return g
}

export function PapelEditable({ partes, fuera, alQuitar }: { partes: readonly Parte[]; fuera: readonly RenglonPapel[]; alQuitar: (r: RenglonPapel) => void }) {
  const grupos = porClave(partes)
  /** Un toque entre renglones va al quitable más cercano. */
  const cercano = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button')) return
    let mejor: { r: RenglonPapel; d: number } | null = null
    for (const b of e.currentTarget.querySelectorAll<HTMLElement>('.tk-renglon:not([data-fuera]) > button')) {
      const c = b.getBoundingClientRect()
      const d = Math.max(c.top - e.clientY, e.clientY - c.bottom, 0)
      if (d <= CERCA && (!mejor || d < mejor.d)) mejor = { r: b.dataset.renglon as RenglonPapel, d }
    }
    if (mejor) alQuitar(mejor.r)
  }
  const nodo = (g: (typeof grupos)[number]): ReactNode => <PapelImpreso partes={g.partes} />
  return (
    <div className="s-recibo tk-hoja" onClick={cercano}>
      {grupos.map((g, i) =>
        g.clave ? (
          <div key={g.clave} className="tk-renglon" data-fuera={fuera.includes(g.clave) ? '' : undefined} inert={fuera.includes(g.clave)}>
            <button type="button" data-renglon={g.clave} onClick={() => alQuitar(g.clave!)}>
              <span className="sr-only">Quitar {RENGLONES[g.clave]}: </span>
              {nodo(g)}
            </button>
          </div>
        ) : (
          <div key={i}>{nodo(g)}</div>
        ),
      )}
    </div>
  )
}
