import { useEffect, useState, type ReactNode } from 'react'

import type { Viva } from '~/maqueta/escenario'
import { usePrefs } from '~/site/prefs'

import type { Quieta } from './quieta'
import { useViva } from './viva'

// Un objeto en 3D vivo, o el mismo dibujado de frente: en la versión ligera, sin tarjeta de video o si algo falla. Es un dibujo:
// lo que dice también está escrito en la pantalla.

type Montar<Que> = (con: { lienzo: HTMLCanvasElement; alPerder: () => void }) => Promise<Viva<Que>>
type Props<Que> = {
  /** Baja y arma el 3D. Tiene que ser siempre la misma. */
  carga: () => Promise<Montar<Que>>
  que: Que
  /** Su imagen fija, mientras se arma. */
  quieta?: Quieta
  /** El de la versión ligera. */
  deFrente: ReactNode
}

export function EnTresD<Que>({ deFrente, ...p }: Props<Que>) {
  const { version } = usePrefs()
  const [sin3D, setSin3D] = useState(false)
  if (version === 'ligera' || sin3D) return deFrente
  return <Vivo {...p} alFallar={() => setSin3D(true)} />
}

function Vivo<Que>({ carga, que, quieta, alFallar }: Omit<Props<Que>, 'deFrente'> & { alFallar: () => void }) {
  const { tema, movimiento } = usePrefs()
  const { lienzo, viva, lista, viste } = useViva<Viva<Que>>((con) => carga().then((montar) => montar(con)), alFallar, undefined, () => quieta ?? null)
  useEffect(() => viva?.quieto(movimiento === 'calma'), [viva, movimiento])
  useEffect(() => (viva ? viste(viva.vestir(que, tema === 'dark')) : undefined), [viva, viste, que, tema])
  return <canvas ref={lienzo} aria-hidden data-lista={lista ? '' : undefined} />
}
