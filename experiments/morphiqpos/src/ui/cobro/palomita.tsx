import { forwardRef } from 'react'

import { cx } from '~/ui/base'

// La palomita del cobro: un aro y la marca, que se trazan con stroke-dashoffset. `pathLength` normaliza el
// largo (1) para que el CSS no dependa de medidas.

/** El disco de cristal con la palomita. Lo comparten las tres escenas: la terminal, la pila de billetes y el aro
 *  acaban siendo este mismo disco. El `ref` apunta a su caja (para llevar la palomita al recibo). */
export const Disco = forwardRef<HTMLDivElement, { forma?: 'terminal' | 'disco'; children?: React.ReactNode; className?: string }>(function Disco({ forma = 'disco', children, className }, ref) {
  return (
    <div className={cx('a-cobro-disco', className)} data-forma={forma}>
      <div ref={ref} className="a-cobro-disco-caja">
        {children}
        <Palomita />
      </div>
    </div>
  )
})

/** La marca, para trazarla también en otro lado (ui/senal.tsx). */
export const TRAZO_PALOMITA = 'M20.5 33.2 28.4 41 44 24.5'

export function Palomita() {
  return (
    <svg className="a-cobro-marca" viewBox="0 0 64 64" fill="none" aria-hidden>
      <circle cx="32" cy="32" r="29" pathLength={1} />
      <path d={TRAZO_PALOMITA} pathLength={1} />
    </svg>
  )
}
